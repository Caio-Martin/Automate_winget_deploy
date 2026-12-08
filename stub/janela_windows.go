//go:build windows

// Janelas do instalador: a caixa de progresso e o resumo usam o TaskDialog do
// proprio Windows (comctl32 v6, ativado pelo manifesto "gui" do go-winres), o
// mesmo componente das caixas de copia de arquivos. Sem dependencias extras.
package main

import (
	"encoding/binary"
	"runtime"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	comctl32               = windows.NewLazySystemDLL("comctl32.dll")
	procTaskDialogIndirect = comctl32.NewProc("TaskDialogIndirect")
	user32                 = windows.NewLazySystemDLL("user32.dll")
	procSendMessageW       = user32.NewProc("SendMessageW")
	procMessageBoxW        = user32.NewProc("MessageBoxW")
	shell32                = windows.NewLazySystemDLL("shell32.dll")
	procExtractIconExW     = shell32.NewProc("ExtractIconExW")
)

const (
	wmUser               = 0x0400
	tdmClickButton       = wmUser + 102
	tdmSetProgressBarPos = wmUser + 106
	tdmSetElementText    = wmUser + 108
	tdmEnableButton      = wmUser + 111
	tdmUpdateElementText = wmUser + 114

	tdnCreated          = 0
	tdnButtonClicked    = 2
	tdnHyperlinkClicked = 3
	tdnTimer            = 4

	tdeContent         = 0
	tdeMainInstruction = 3

	tdfEnableHyperlinks         = 0x0001
	tdfUseHiconMain             = 0x0002
	tdfAllowDialogCancellation  = 0x0008
	tdfExpandedByDefault        = 0x0080
	TDF_SHOW_PROGRESS_BAR       = 0x0200
	tdfCallbackTimer            = 0x0800
	tdfPositionRelativeToWindow = 0x1000

	tdcbfCancel = 0x0008
	tdcbfClose  = 0x0020
	idCancel    = 2

	tdWarningIcon     = 0xFFFF
	tdErrorIcon       = 0xFFFE
	tdInformationIcon = 0xFFFD

	sFalse = 1
)

// dialogo descreve um TaskDialog. aoEvento recebe as notificacoes (TDN_*).
type dialogo struct {
	titulo, instrucao, conteudo, expandido string
	verMais, verMenos, rodape              string
	flags, botoes, largura                 uint32
	icone                                  uintptr // TD_*_ICON ou 0
	hicon                                  uintptr // icone do .exe (tem prioridade)
	aoEvento                               func(hwnd uintptr, msg uint32, w, l uintptr) uintptr
}

var (
	dialogoAtual *dialogo
	// Um callback so para o processo todo: o Go limita a quantidade deles.
	trampolim = syscall.NewCallback(func(hwnd, msg, w, l, ref uintptr) uintptr {
		if d := dialogoAtual; d != nil && d.aoEvento != nil {
			return d.aoEvento(hwnd, uint32(msg), w, l)
		}
		return 0
	})
)

func utf16(s string) []uint16 {
	p, _ := windows.UTF16FromString(s)
	return p
}

func enviar(hwnd uintptr, msg uint32, w, l uintptr) uintptr {
	r, _, _ := procSendMessageW.Call(hwnd, uintptr(msg), w, l)
	return r
}

// trocarTexto: SET recalcula o tamanho da janela; UPDATE so redesenha (sem piscar).
func trocarTexto(hwnd uintptr, elemento int, texto string, recalcular bool) {
	p := utf16(texto)
	msg := uint32(tdmUpdateElementText)
	if recalcular {
		msg = tdmSetElementText
	}
	enviar(hwnd, msg, uintptr(elemento), uintptr(unsafe.Pointer(&p[0])))
	runtime.KeepAlive(p)
}

// mostrar abre o dialogo e bloqueia ate ele fechar. Devolve o botao clicado,
// ou -1 se o TaskDialog nao existir (Windows sem comctl32 v6).
func (d *dialogo) mostrar() int {
	if procTaskDialogIndirect.Find() != nil {
		return -1
	}
	var guardar [][]uint16 // textos precisam viver ate o dialogo fechar
	txt := func(s string) uint64 {
		if s == "" {
			return 0
		}
		p := utf16(s)
		guardar = append(guardar, p)
		return uint64(uintptr(unsafe.Pointer(&p[0])))
	}
	// TASKDIALOGCONFIG e empacotada em 1 byte (pshpack1.h): 160 bytes no x64.
	cfg := make([]byte, 160)
	u32 := func(off int, v uint32) { binary.LittleEndian.PutUint32(cfg[off:], v) }
	u64 := func(off int, v uint64) { binary.LittleEndian.PutUint64(cfg[off:], v) }
	flags, icone := d.flags, uint64(d.icone)
	if d.hicon != 0 {
		flags |= tdfUseHiconMain
		icone = uint64(d.hicon)
	}
	u32(0, 160)                 // cbSize
	u32(20, flags)              // dwFlags
	u32(24, d.botoes)           // dwCommonButtons
	u64(28, txt(d.titulo))      // pszWindowTitle
	u64(36, icone)              // hMainIcon / pszMainIcon
	u64(44, txt(d.instrucao))   // pszMainInstruction
	u64(52, txt(d.conteudo))    // pszContent
	u64(100, txt(d.expandido))  // pszExpandedInformation
	u64(108, txt(d.verMenos))   // pszExpandedControlText
	u64(116, txt(d.verMais))    // pszCollapsedControlText
	u64(132, txt(d.rodape))     // pszFooter
	u64(140, uint64(trampolim)) // pfCallback
	u32(156, d.largura)         // cxWidth (unidades de dialogo)
	botao := new(int32)
	dialogoAtual = d
	r, _, _ := procTaskDialogIndirect.Call(uintptr(unsafe.Pointer(&cfg[0])), uintptr(unsafe.Pointer(botao)), 0, 0)
	dialogoAtual = nil
	runtime.KeepAlive(guardar)
	runtime.KeepAlive(cfg)
	if r != 0 {
		return -1
	}
	return int(*botao)
}

func iconeDoExe() uintptr {
	exe, err := windows.UTF16PtrFromString(executavel())
	if err != nil {
		return 0
	}
	var grande uintptr
	procExtractIconExW.Call(uintptr(unsafe.Pointer(exe)), 0, uintptr(unsafe.Pointer(&grande)), 0, 1)
	return grande
}

// caixaSimples: ultimo recurso quando o TaskDialog nao abre.
func caixaSimples(titulo, texto string, erro bool) {
	t, x := utf16(titulo), utf16(texto)
	estilo := uintptr(0x40) // MB_ICONINFORMATION
	if erro {
		estilo = 0x10 // MB_ICONERROR
	}
	procMessageBoxW.Call(0, uintptr(unsafe.Pointer(&x[0])), uintptr(unsafe.Pointer(&t[0])), estilo)
}

// avisoErro: problema antes de comecar (nada foi instalado).
func avisoErro(instrucao, texto string, auto bool) {
	d := &dialogo{titulo: tituloJanela, instrucao: instrucao, conteudo: texto,
		botoes: tdcbfClose, icone: tdErrorIcon, flags: tdfAllowDialogCancellation | tdfCallbackTimer, largura: 240}
	d.aoEvento = fecharSozinho(auto)
	if d.mostrar() < 0 {
		caixaSimples(tituloJanela, instrucao+"\n\n"+texto, true)
	}
}

// fecharSozinho: nos testes automaticos (WGTK_SEM_PAUSA=1) a janela fecha em 8 s.
func fecharSozinho(auto bool) func(uintptr, uint32, uintptr, uintptr) uintptr {
	inicio := time.Now()
	return func(hwnd uintptr, msg uint32, w, l uintptr) uintptr {
		if auto && msg == tdnTimer && time.Since(inicio) > 8*time.Second {
			enviar(hwnd, tdmClickButton, idCancel, 0)
		}
		return 0
	}
}

// janelaProgresso mostra a barra ate o Estado terminar. Cancelar pede para
// parar depois do programa atual (interromper um instalador no meio pode
// deixar o programa quebrado). Devolve false se a janela nao abriu.
func janelaProgresso(e *Estado, hicon uintptr) bool {
	ultimaVersao, ultimaInstrucao, fechando := -1, "", false
	d := &dialogo{
		titulo:    tituloJanela,
		instrucao: "Preparando...",
		conteudo:  " \n ",
		botoes:    tdcbfCancel,
		hicon:     hicon,
		flags:     TDF_SHOW_PROGRESS_BAR | tdfCallbackTimer | tdfAllowDialogCancellation | tdfPositionRelativeToWindow,
		largura:   260,
	}
	d.aoEvento = func(hwnd uintptr, msg uint32, w, l uintptr) uintptr {
		switch msg {
		case tdnTimer:
			instr, det, pos, v, fim := e.Ler()
			if e.Cancelado() && !fim {
				// o programa atual termina; os seguintes ficam de fora
				instr = "Cancelando: terminando o programa atual"
			}
			if v != ultimaVersao || instr != ultimaInstrucao {
				novo := instr != ultimaInstrucao
				if novo {
					trocarTexto(hwnd, tdeMainInstruction, instr, true)
					ultimaInstrucao = instr
				}
				trocarTexto(hwnd, tdeContent, det, novo)
				enviar(hwnd, tdmSetProgressBarPos, uintptr(pos), 0)
				ultimaVersao = v
			}
			if fim && !fechando {
				fechando = true
				enviar(hwnd, tdmEnableButton, idCancel, 1)
				enviar(hwnd, tdmClickButton, idCancel, 0)
			}
		case tdnButtonClicked:
			if fechando {
				return 0
			}
			if !e.Cancelado() {
				e.PedirCancelamento()
				enviar(hwnd, tdmEnableButton, idCancel, 0)
			}
			return sFalse // a janela fica aberta ate o programa atual terminar
		}
		return 0
	}
	return d.mostrar() >= 0
}

// janelaResumo: resultado de cada programa e link para o log.
func janelaResumo(instrucao, conteudo, detalhes, logPath string, temFalha, auto bool, hicon uintptr) {
	icone := uintptr(tdInformationIcon)
	if temFalha {
		icone = tdWarningIcon
	}
	d := &dialogo{
		titulo: tituloJanela, instrucao: instrucao, conteudo: conteudo, expandido: detalhes,
		verMais: "Ver cada programa", verMenos: "Ocultar detalhes",
		botoes: tdcbfClose, icone: icone, largura: 260,
		flags: tdfAllowDialogCancellation | tdfCallbackTimer | tdfExpandedByDefault,
	}
	if logPath != "" {
		d.rodape = `Detalhes técnicos: <a href="log">abrir o log da instalação</a>`
		d.flags |= tdfEnableHyperlinks
	}
	fechar := fecharSozinho(auto)
	d.aoEvento = func(hwnd uintptr, msg uint32, w, l uintptr) uintptr {
		if msg == tdnHyperlinkClicked && logPath != "" {
			abrirArquivo(logPath)
			return 0
		}
		return fechar(hwnd, msg, w, l)
	}
	if d.mostrar() < 0 {
		caixaSimples(tituloJanela, instrucao+"\n\n"+conteudo+"\n\n"+detalhes, temFalha)
	}
}

func abrirArquivo(caminho string) {
	verbo, _ := windows.UTF16PtrFromString("open")
	arq, _ := windows.UTF16PtrFromString(caminho)
	windows.ShellExecute(0, verbo, arq, nil, nil, windows.SW_SHOWNORMAL)
}
