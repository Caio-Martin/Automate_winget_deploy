//go:build windows

package main

import (
	"debug/pe"
	"os"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

// atalhoPortatil cria o atalho do menu Iniciar de um programa portatil recem
// instalado e devolve o aviso para o resumo, ou "" quando o pacote nao e
// portatil. Sem PowerShell: um instalador sem assinatura que abre
// "powershell -ExecutionPolicy Bypass -EncodedCommand" parece malware para o
// antivirus. Falha aqui nunca derruba a instalacao.
func atalhoPortatil(app App) string {
	raizes := []string{
		filepath.Join(os.Getenv("LOCALAPPDATA"), "Microsoft", "WinGet", "Packages"),
		filepath.Join(os.Getenv("ProgramFiles"), "WinGet", "Packages"),
	}
	d := decidir(pastaDoPacote(raizes, app.ID), exeComJanela, tamanhoArquivo)
	if d.Atalho == "" {
		return d.Aviso
	}
	menu := pastaDoMenu(d.Atalho, os.Getenv("ProgramFiles"), os.Getenv("ProgramData"), os.Getenv("APPDATA"))
	if menu == "" {
		return ""
	}
	lnk := filepath.Join(menu, nomeDoAtalho(app.Name, app.ID, "", d.Atalho)+".lnk")
	if err := gravarAtalho(lnk, d.Atalho, filepath.Dir(d.Atalho)); err != nil {
		return ""
	}
	return d.Aviso
}

func tamanhoArquivo(caminho string) int64 {
	if info, err := os.Stat(caminho); err == nil {
		return info.Size()
	}
	return 0
}

// exeComJanela le o cabecalho PE: subsistema 2 = interface grafica, 3 = console.
func exeComJanela(caminho string) bool {
	f, err := pe.Open(caminho)
	if err != nil {
		return false
	}
	defer f.Close()
	switch oh := f.OptionalHeader.(type) {
	case *pe.OptionalHeader64:
		return oh.Subsystem == pe.IMAGE_SUBSYSTEM_WINDOWS_GUI
	case *pe.OptionalHeader32:
		return oh.Subsystem == pe.IMAGE_SUBSYSTEM_WINDOWS_GUI
	}
	return false
}

// Interfaces COM do atalho (shobjidl.h). Os metodos seguem a ordem do vtable.
var (
	clsidShellLink = windows.GUID{Data1: 0x00021401, Data2: 0, Data3: 0, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidShellLinkW  = windows.GUID{Data1: 0x000214F9, Data2: 0, Data3: 0, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidPersistFile = windows.GUID{Data1: 0x0000010B, Data2: 0, Data3: 0, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
)

var procCoCreateInstance = windows.NewLazySystemDLL("ole32.dll").NewProc("CoCreateInstance")

type iUnknownVtbl struct {
	queryInterface, addRef, release uintptr
}

type iShellLinkVtbl struct {
	iUnknownVtbl
	getPath, getIDList, setIDList, getDescription, setDescription uintptr
	getWorkingDirectory, setWorkingDirectory                      uintptr
	getArguments, setArguments, getHotkey, setHotkey              uintptr
	getShowCmd, setShowCmd, getIconLocation, setIconLocation      uintptr
	setRelativePath, resolve, setPath                             uintptr
}

type iPersistFileVtbl struct {
	iUnknownVtbl
	getClassID, isDirty, load, save, saveCompleted, getCurFile uintptr
}

type comObj struct{ vtbl unsafe.Pointer }

func gravarAtalho(lnk, alvo, pasta string) error {
	runtime.LockOSThread() // COM e por thread
	defer runtime.UnlockOSThread()
	if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil {
		return err
	}
	defer windows.CoUninitialize()

	var obj *comObj
	hr, _, _ := procCoCreateInstance.Call(uintptr(unsafe.Pointer(&clsidShellLink)), 0, uintptr(windows.CLSCTX_INPROC_SERVER),
		uintptr(unsafe.Pointer(&iidShellLinkW)), uintptr(unsafe.Pointer(&obj)))
	if int32(hr) < 0 {
		return syscall.Errno(hr)
	}
	link := (*iShellLinkVtbl)(obj.vtbl)
	defer syscall.SyscallN(link.release, uintptr(unsafe.Pointer(obj)))

	chamar := func(metodo uintptr, args ...uintptr) error {
		r, _, _ := syscall.SyscallN(metodo, append([]uintptr{uintptr(unsafe.Pointer(obj))}, args...)...)
		if int32(r) < 0 {
			return syscall.Errno(r)
		}
		return nil
	}
	pAlvo, err := windows.UTF16PtrFromString(alvo)
	if err != nil {
		return err
	}
	pPasta, err := windows.UTF16PtrFromString(pasta)
	if err != nil {
		return err
	}
	if err := chamar(link.setPath, uintptr(unsafe.Pointer(pAlvo))); err != nil {
		return err
	}
	if err := chamar(link.setWorkingDirectory, uintptr(unsafe.Pointer(pPasta))); err != nil {
		return err
	}

	var arq *comObj
	r, _, _ := syscall.SyscallN(link.queryInterface, uintptr(unsafe.Pointer(obj)),
		uintptr(unsafe.Pointer(&iidPersistFile)), uintptr(unsafe.Pointer(&arq)))
	if int32(r) < 0 {
		return syscall.Errno(r)
	}
	persist := (*iPersistFileVtbl)(arq.vtbl)
	defer syscall.SyscallN(persist.release, uintptr(unsafe.Pointer(arq)))
	pLnk, err := windows.UTF16PtrFromString(lnk)
	if err != nil {
		return err
	}
	r, _, _ = syscall.SyscallN(persist.save, uintptr(unsafe.Pointer(arq)), uintptr(unsafe.Pointer(pLnk)), 1)
	if int32(r) < 0 {
		return syscall.Errno(r)
	}
	return nil
}
