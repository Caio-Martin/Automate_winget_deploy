//go:build windows

// Instalador .exe do WinGet Toolkit.
//
// Copia o comportamento do "site de referência express installer": um executavel fixo
// que le a lista de apps embutida nele mesmo, pede elevacao sozinho, instala
// app por app via winget e explica os erros comuns em portugues.
//
// Diferenca de desenho em relacao ao site de referência: la o servidor grava a lista
// como recurso do PE e assina o arquivo. Aqui o site e estatico, entao o
// NAVEGADOR cola a lista no FIM do executavel (overlay), com um trailer fixo:
//
//	[stub.exe][JSON da config][uint32 LE tamanho do JSON]["WGTKCFG1"]
//
// O stub le os ultimos 12 bytes de si mesmo para achar o JSON. O stub nao e
// assinado (sem certificado), entao o SmartScreen avisa na primeira execucao.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"golang.org/x/sys/windows"
)

const flagElevado = "--elevado"

// Codigos de saida do winget que merecem explicacao (APPINSTALLER_CLI_ERROR_*).
var errosConhecidos = map[uint32]string{
	0x8A15002B: "já instalado (nenhuma versão mais nova disponível)",
	0x8A150014: "pacote não encontrado no repositório do winget",
	0x8A150109: "instalado; precisa reiniciar o Windows para concluir",
	0x8A150101: "outro instalador está rodando (ex. Windows Update); tente de novo depois",
	0x8A150102: "o instalador recusou: versão mais nova já instalada",
	0x8A15010B: "o instalador recusou: aplicativo em uso; feche-o e tente de novo",
	0x8A150103: "o instalador está sendo usado por outro processo",
	0x8A150011: "hash do instalador não confere (download corrompido ou pacote alterado)",
	0x8A15000F: "dados da fonte do winget ausentes; rode 'winget source reset --force'",
	0x8A150019: "o termo de uso do pacote não foi aceito",
}

// Codigos que nao sao falha do ponto de vista de quem quer o app instalado.
var contaComoOK = map[uint32]bool{0x8A15002B: true, 0x8A150109: true}

func lerConfig() (Config, error) {
	exe, err := os.Executable()
	if err != nil {
		return Config{}, err
	}
	f, err := os.Open(exe)
	if err != nil {
		return Config{}, err
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return Config{}, err
	}
	return parseConfig(f, st.Size())
}

func elevado() bool {
	return windows.GetCurrentProcessToken().IsElevated()
}

// Reabre o proprio executavel como administrador (aviso do UAC), igual ao
// site de referência com --elevated-install. O processo original termina em seguida.
func reabrirComoAdmin() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	verbo, _ := windows.UTF16PtrFromString("runas")
	arq, _ := windows.UTF16PtrFromString(exe)
	args, _ := windows.UTF16PtrFromString(flagElevado)
	dir, _ := windows.UTF16PtrFromString(filepath.Dir(exe))
	return windows.ShellExecute(0, verbo, arq, args, dir, windows.SW_SHOWNORMAL)
}

func acharWinget() (string, error) {
	if p, err := exec.LookPath("winget"); err == nil {
		return p, nil
	}
	alias := filepath.Join(os.Getenv("LOCALAPPDATA"), "Microsoft", "WindowsApps", "winget.exe")
	if _, err := os.Stat(alias); err == nil {
		return alias, nil
	}
	return "", errors.New("winget não encontrado. Atualize o \"Instalador de Aplicativo\" pela Microsoft Store e rode de novo")
}

type resultado struct {
	app    App
	codigo uint32
	ok     bool
	msg    string
}

func instalar(winget string, app App, silent bool, log io.Writer) resultado {
	fonte := app.Source
	if fonte == "" {
		fonte = "winget"
	}
	args := []string{"install", "--id", app.ID, "--exact", "--source", fonte,
		"--accept-source-agreements", "--accept-package-agreements", "--disable-interactivity"}
	if silent {
		args = append(args, "--silent")
	}
	fmt.Fprintf(log, "\n> winget %s\n", strings.Join(args, " "))
	cmd := exec.Command(winget, args...)
	cmd.Stdout = io.MultiWriter(os.Stdout, log)
	cmd.Stderr = io.MultiWriter(os.Stderr, log)
	err := cmd.Run()

	r := resultado{app: app}
	var exitErr *exec.ExitError
	switch {
	case err == nil:
		r.ok, r.msg = true, "instalado"
	case errors.As(err, &exitErr):
		r.codigo = uint32(exitErr.ExitCode())
		r.ok = contaComoOK[r.codigo]
		if m, ok := errosConhecidos[r.codigo]; ok {
			r.msg = m
		} else {
			r.msg = fmt.Sprintf("falhou (código 0x%08X)", r.codigo)
		}
	default:
		r.msg = "não foi possível executar o winget: " + err.Error()
	}
	fmt.Fprintf(log, "< resultado: ok=%v codigo=0x%08X %s\n", r.ok, r.codigo, r.msg)
	return r
}

func esperarEnter(semPausa bool) {
	if semPausa {
		return
	}
	fmt.Print("\nPressione Enter para fechar...")
	bufio.NewReader(os.Stdin).ReadString('\n')
}

func main() {
	// Acentos no console: sem isso o cmd mostra "instala\xe7\xe3o".
	windows.SetConsoleOutputCP(65001)
	semPausa := os.Getenv("WGTK_SEM_PAUSA") == "1" // usado so pelos testes automatizados

	fmt.Println("WinGet Toolkit — instalador")
	fmt.Println(strings.Repeat("─", 44))

	cfg, err := lerConfig()
	if err != nil {
		fmt.Println("Erro:", err)
		esperarEnter(semPausa)
		os.Exit(2)
	}

	if !elevado() {
		jaTentou := len(os.Args) > 1 && os.Args[1] == flagElevado
		if !jaTentou {
			fmt.Println("Pedindo permissão de administrador...")
			if err := reabrirComoAdmin(); err == nil {
				return
			}
		}
		fmt.Println("A permissão de administrador foi recusada — nada foi instalado.")
		fmt.Println("Rode de novo e aceite o aviso do Windows.")
		esperarEnter(semPausa)
		os.Exit(3)
	}

	winget, err := acharWinget()
	if err != nil {
		fmt.Println("Erro:", err)
		esperarEnter(semPausa)
		os.Exit(4)
	}

	logPath := filepath.Join(os.TempDir(), fmt.Sprintf("winget-toolkit-%s.log", time.Now().Format("20060102-150405")))
	logF, err := os.Create(logPath)
	if err != nil {
		logF = nil
	}
	var log io.Writer = io.Discard
	if logF != nil {
		defer logF.Close()
		log = logF
	}

	fmt.Printf("%d aplicativo(s) para instalar.\n", len(cfg.Apps))
	var res []resultado
	for i, app := range cfg.Apps {
		fmt.Printf("\n[%d/%d] %s (%s)\n", i+1, len(cfg.Apps), app.Name, app.ID)
		r := instalar(winget, app, cfg.Silent, log)
		marca := "✓"
		if !r.ok {
			marca = "✗"
		}
		fmt.Printf("    %s %s\n", marca, r.msg)
		res = append(res, r)
	}

	ok, falhas := 0, 0
	fmt.Println("\n" + strings.Repeat("─", 44))
	fmt.Println("Resumo:")
	for _, r := range res {
		marca := "✓"
		if r.ok {
			ok++
		} else {
			marca = "✗"
			falhas++
		}
		fmt.Printf("  %s %-28s %s\n", marca, r.app.Name, r.msg)
	}
	fmt.Printf("\n%d de %d concluído(s).", ok, len(res))
	if logF != nil {
		fmt.Printf(" Log completo: %s", logPath)
	}
	fmt.Println()
	esperarEnter(semPausa)
	if falhas > 0 {
		os.Exit(1)
	}
}
