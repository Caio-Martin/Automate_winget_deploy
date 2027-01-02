//go:build windows

// Instalador .exe do WinGet Toolkit.
//
// Executavel fixo que le a lista de apps do proprio nome
// (win-auto_<codigos>.exe, ver config.go), pede elevacao sozinho e instala app
// por app via winget. Nao abre console: mostra uma janela de progresso do
// proprio Windows e, no fim, um resumo com o resultado de cada programa. E o
// mesmo arquivo para todo mundo, entao pode ser assinado. Sem certificado, o
// SmartScreen avisa na primeira execucao.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"

	"golang.org/x/sys/windows"
)

const (
	flagElevado  = "--elevado"
	tituloJanela = "WinGet Toolkit"
	// O winget e um programa de console: sem esta flag cada chamada abriria uma
	// janela preta.
	CREATE_NO_WINDOW = 0x08000000
)

// Codigos de saida do winget que merecem explicacao (APPINSTALLER_CLI_ERROR_*).
var errosConhecidos = map[uint32]string{
	0x8A15002B:          "já instalado (nenhuma versão mais nova disponível)",
	0x8A150014:          "pacote não encontrado no repositório do winget",
	0x8A150109:          "instalado; precisa reiniciar o Windows para concluir",
	0x8A150101:          "outro instalador está rodando (ex. Windows Update); tente de novo depois",
	0x8A150102:          "o instalador recusou: versão mais nova já instalada",
	0x8A15010B:          "o instalador recusou: aplicativo em uso; feche-o e tente de novo",
	0x8A150103:          "o instalador está sendo usado por outro processo",
	0x8A150011:          "hash do instalador não confere (download corrompido ou pacote alterado)",
	codigoEscopoUsuario: "o winget não instala este pacote (só para o usuário) como Administrador",
	0x8A15000F:          "dados da fonte do winget ausentes; rode 'winget source reset --force'",
	0x8A150019:          "o termo de uso do pacote não foi aceito",
}

// winget 1.30 (visto na VM de teste): "The requested operation is not permitted from an
// administrator context on packages installed within the user scope."
const codigoEscopoUsuario uint32 = 0x8A15007D

// Codigos que nao sao falha do ponto de vista de quem quer o app instalado.
var contaComoOK = map[uint32]bool{0x8A15002B: true, 0x8A150109: true}

func executavel() string {
	exe, err := os.Executable()
	if err != nil {
		return os.Args[0]
	}
	return exe
}

func lerConfig() (Config, error) {
	caminho := executavel()
	var doAnexo []string
	var opc map[string]Opcoes
	if f, err := os.Open(caminho); err == nil {
		defer f.Close()
		if info, err := f.Stat(); err == nil {
			// O bloco de opcoes e o ultimo do arquivo: sai primeiro, e o anexo de
			// ids (se houver) vem logo antes dele.
			var bloco int64
			if opc, bloco, err = lerOpcoes(f, info.Size()); err != nil {
				return Config{}, err
			}
			if doAnexo, err = lerAnexo(f, info.Size()-bloco); err != nil {
				return Config{}, err
			}
		}
	}
	cfg, err := configDe(caminho, catalogo, doAnexo)
	if err == nil {
		aplicarOpcoes(cfg.Apps, opc)
	}
	return cfg, err
}

func elevado() bool {
	return windows.GetCurrentProcessToken().IsElevated()
}

// Reabre o proprio executavel como administrador (aviso do UAC). O processo
// original termina em seguida.
func reabrirComoAdmin() error {
	exe := executavel()
	verbo, _ := windows.UTF16PtrFromString("runas")
	arq, _ := windows.UTF16PtrFromString(exe)
	args, _ := windows.UTF16PtrFromString(flagElevado)
	dir, _ := windows.UTF16PtrFromString(filepath.Dir(exe))
	return windows.ShellExecute(0, verbo, arq, args, dir, windows.SW_SHOWNORMAL)
}

type resultado struct {
	app    App
	codigo uint32
	ok     bool
	msg    string
}

// instalar roda o winget sem janela, le a saida linha a linha (para a barra de
// progresso) e grava tudo no log.
func instalar(winget string, app App, silent bool, log io.Writer, fase func(Fase)) resultado {
	r := instalarCom(winget, app, silent, log, fase)
	// Escopo escolhido pela pessoa vale: so tenta de novo quando ela nao escolheu.
	if r.codigo == codigoEscopoUsuario && app.Opc.Escopo == "" {
		// winget 1.30+: pacote de escopo de usuario (ex. portatil) nao instala
		// como Administrador. Para todos os usuarios (--scope machine) ele aceita.
		fmt.Fprintln(log, "< pacote so de usuario recusado como Administrador; tentando para todos os usuarios (--scope machine)")
		r = instalarCom(winget, app, silent, log, fase, "--scope", "machine")
	}
	return r
}

func instalarCom(winget string, app App, silent bool, log io.Writer, fase func(Fase), extra ...string) resultado {
	args := argsInstalar(app, silent, extra...)
	fmt.Fprintf(log, "\n> winget %s\n", strings.Join(args, " "))
	cmd := exec.Command(winget, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: CREATE_NO_WINDOW}
	r := resultado{app: app}
	saida, err := cmd.StdoutPipe()
	if err == nil {
		cmd.Stderr = cmd.Stdout
		err = cmd.Start()
	}
	if err != nil {
		r.msg = "não foi possível executar o winget: " + err.Error()
		fmt.Fprintf(log, "< %s\n", r.msg)
		return r
	}
	leitor := bufio.NewScanner(saida)
	leitor.Buffer(make([]byte, 64*1024), 1024*1024)
	leitor.Split(DividirLinhas)
	parar := func() {}
	for leitor.Scan() {
		linha := leitor.Text()
		if strings.TrimSpace(linha) == "" {
			continue
		}
		fmt.Fprintln(log, linha)
		f, ok := InterpretarLinha(linha)
		if !ok {
			continue
		}
		parar() // fase nova: o download anterior (se havia) acabou
		parar = func() {}
		fase(f)
		if f.Frac == fracBaixando {
			if url := URLDoDownload(linha); url != "" {
				parar = mostrarTamanho(url, fase)
			}
		}
	}
	parar()
	err = cmd.Wait()

	var exitErr *exec.ExitError
	switch {
	case err == nil:
		r.ok, r.msg = true, "instalado"
	case errors.As(err, &exitErr):
		r.codigo = uint32(exitErr.ExitCode())
		r.ok = contaComoOK[r.codigo]
		if r.codigo == codigoEscopoUsuario && app.Opc.Escopo == "user" {
			r.msg = "o winget recusou instalar só para o usuário como Administrador; escolha Padrão ou Todos os usuários no site"
		} else if m, ok := errosConhecidos[r.codigo]; ok {
			r.msg = m
		} else {
			r.msg = fmt.Sprintf("falhou (código 0x%08X)", r.codigo)
		}
	default:
		r.msg = "o winget parou: " + err.Error()
	}
	fmt.Fprintf(log, "< resultado: ok=%v codigo=0x%08X %s\n", r.ok, r.codigo, r.msg)
	return r
}

func main() {
	// O TaskDialog e o callback dele precisam ficar na mesma thread do Windows.
	runtime.LockOSThread()
	auto := os.Getenv("WGTK_SEM_PAUSA") == "1" // usado so pelos testes automatizados
	hicon := iconeDoExe()

	cfg, err := lerConfig()
	if err != nil {
		avisoErro("Não consegui ler a lista de programas", err.Error()+"\n\nBaixe o instalador de novo no site.", auto)
		os.Exit(2)
	}

	if !elevado() {
		jaTentou := len(os.Args) > 1 && os.Args[1] == flagElevado
		if !jaTentou {
			if err := reabrirComoAdmin(); err == nil {
				return
			}
		}
		avisoErro("Nada foi instalado", "A permissão de administrador foi recusada.\nRode de novo e clique em Sim no aviso do Windows.", auto)
		os.Exit(3)
	}

	// Log com nome aleatorio e criado com O_EXCL (os.CreateTemp): este processo e
	// elevado, e um nome previsivel em %TEMP% deixava um processo comum do mesmo
	// usuario pre-criar um link ali e fazer o admin escrever em outro arquivo.
	var log io.Writer = io.Discard
	logPath := ""
	if logF, err := criarLog(""); err == nil {
		defer logF.Close()
		log = logF
		logPath = logF.Name()
	}
	fmt.Fprintf(log, "WinGet Toolkit: %d programa(s); %d código(s) ignorado(s)\n", len(cfg.Apps), len(cfg.Ignorados))

	n := len(cfg.Apps)
	estado := &Estado{}
	var res []resultado
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		defer estado.Terminar()
		// Sem winget funcionando, instala o Instalador de Aplicativo antes.
		winget, err := garantirWinget(log, func(texto string, pos int) {
			estado.Mostrar("Preparando o winget", texto, pos)
		})
		if err != nil {
			fmt.Fprintf(log, "< sem winget: %v\n", err)
			for _, app := range cfg.Apps {
				res = append(res, resultado{app: app, msg: "sem o winget: " + err.Error()})
			}
			return
		}
		for i, app := range cfg.Apps {
			if estado.Cancelado() {
				res = append(res, resultado{app: app, msg: "cancelado antes de começar"})
				continue
			}
			instrucao := fmt.Sprintf("Instalando %d de %d", i+1, n)
			estado.Mostrar(instrucao, app.Name+"\nPreparando...", PercentualGeral(i, n, 0))
			r := instalar(winget, app, cfg.Silent, log, func(f Fase) {
				estado.Mostrar(instrucao, app.Name+"\n"+f.Texto, PercentualGeral(i, n, f.Frac))
			})
			if r.ok {
				// Programa portatil: o winget nao cria atalho; sem isso parece que nao instalou.
				if aviso := atalhoPortatil(app); aviso != "" {
					r.msg += " (" + aviso + ")"
					fmt.Fprintf(log, "< atalho: %s\n", aviso)
				}
			}
			res = append(res, r)
		}
		estado.Mostrar("Concluído", "\n ", 100)
	}()

	// Sem TaskDialog (Windows muito antigo) a janela nao abre: instala do mesmo
	// jeito e mostra o resumo numa caixa simples no fim.
	janelaProgresso(estado, hicon)
	wg.Wait()

	ok, falhas, cancelados := 0, 0, 0
	var linhas []string
	for _, r := range res {
		marca := "✓"
		switch {
		case r.ok:
			ok++
		case strings.HasPrefix(r.msg, "cancelado"):
			cancelados++
			marca = "–"
		default:
			falhas++
			marca = "✗"
		}
		linhas = append(linhas, fmt.Sprintf("%s  %s: %s", marca, r.app.Name, r.msg))
	}
	instrucao := fmt.Sprintf("Pronto: %d de %d programas instalados", ok, n)
	if n == 1 {
		instrucao = "Pronto: o programa foi instalado"
		if ok == 0 {
			instrucao = "O programa não foi instalado"
		}
	}
	var partes []string
	if falhas > 0 {
		partes = append(partes, Plural(falhas, "programa não instalou", "programas não instalaram")+". O motivo está na lista abaixo.")
	}
	if cancelados > 0 {
		partes = append(partes, Plural(cancelados, "programa ficou de fora", "programas ficaram de fora")+" porque a instalação foi cancelada.")
	}
	if len(cfg.Ignorados) > 0 {
		partes = append(partes, Plural(len(cfg.Ignorados), "programa do seu pedido saiu do catálogo e foi pulado", "programas do seu pedido saíram do catálogo e foram pulados")+".")
	}
	for _, r := range res {
		if strings.Contains(r.msg, "linha de comando") {
			partes = append(partes, "Programa de linha de comando não ganha atalho: abra um terminal novo para usá-lo.")
			break
		}
	}
	if len(partes) == 0 {
		partes = append(partes, "Os programas já aparecem no menu Iniciar.")
		if n == 1 {
			partes[0] = "O programa já aparece no menu Iniciar."
		}
	}
	fmt.Fprintf(log, "\nResumo: %s\n%s\n", instrucao, strings.Join(linhas, "\n"))
	janelaResumo(instrucao, strings.Join(partes, "\n"), strings.Join(linhas, "\n"), logPath, falhas+cancelados > 0, auto, hicon)

	switch {
	case cancelados > 0:
		os.Exit(5)
	case falhas > 0:
		os.Exit(1)
	}
}
