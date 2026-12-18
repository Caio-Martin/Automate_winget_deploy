//go:build windows

package main

// Winget que funciona antes de instalar. O apelido
// %LOCALAPPDATA%\Microsoft\WindowsApps\winget.exe continua no disco quando o
// Instalador de Aplicativo foi removido ou quebrou, e so falha ao rodar ("O
// sistema nao pode executar o programa especificado", visto na VM 103): por isso
// cada candidato e testado com "winget --version".
//
// Sem nenhum que funcione, baixa da release oficial do winget no GitHub o pacote
// (.msixbundle) e as dependencias da arquitetura e provisiona com o dism.exe do
// proprio Windows (sem PowerShell: antivirus desconfia de instalador sem
// assinatura que abre PowerShell). Na VM, o dism ja deixou o winget registrado
// para o usuario logado, com o apelido funcionando.

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"syscall"
	"time"
)

const releaseWinget = "https://github.com/microsoft/winget-cli/releases/latest/download/"

func wingetFunciona(caminho string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, caminho, "--version")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: CREATE_NO_WINDOW}
	saida, err := cmd.Output()
	return err == nil && strings.HasPrefix(strings.TrimSpace(string(saida)), "v")
}

func candidatosWinget() []string {
	var c []string
	if p, err := exec.LookPath("winget"); err == nil {
		c = append(c, p)
	}
	c = append(c, filepath.Join(os.Getenv("LOCALAPPDATA"), "Microsoft", "WindowsApps", "winget.exe"))
	// Executavel dentro do pacote (versao mais nova primeiro). Listar WindowsApps
	// pode ser negado; ai so ficam os de cima.
	achados, _ := filepath.Glob(filepath.Join(os.Getenv("ProgramFiles"), "WindowsApps", "Microsoft.DesktopAppInstaller_*_8wekyb3d8bbwe", "winget.exe"))
	sort.Sort(sort.Reverse(sort.StringSlice(achados)))
	return append(c, achados...)
}

func acharWinget() (string, error) {
	for _, p := range candidatosWinget() {
		if _, err := os.Stat(p); err == nil && wingetFunciona(p) {
			return p, nil
		}
	}
	return "", errors.New("winget ausente ou quebrado")
}

// Processo de 32 bits em Windows de 64 (nao e o caso do stub, compilado amd64)
// enxergaria a arquitetura errada; PROCESSOR_ARCHITEW6432 corrige.
func arquiteturaDoWindows() string {
	if a := os.Getenv("PROCESSOR_ARCHITEW6432"); a != "" {
		return map[string]string{"AMD64": "x64", "ARM64": "arm64"}[strings.ToUpper(a)]
	}
	switch strings.ToUpper(os.Getenv("PROCESSOR_ARCHITECTURE")) {
	case "ARM64":
		return "arm64"
	case "X86":
		return "x86"
	case "AMD64":
		return "x64"
	}
	return arquiteturaWinget(runtime.GOARCH)
}

// baixar grava url em destino e informa (lidos, total) a cada pedaco.
func baixar(url, destino string, prog func(lidos, total int64)) error {
	cli := &http.Client{Timeout: 30 * time.Minute}
	resp, err := cli.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d em %s", resp.StatusCode, url)
	}
	f, err := os.Create(destino)
	if err != nil {
		return err
	}
	defer f.Close()
	buf := make([]byte, 256*1024)
	var lidos int64
	ultimo := time.Time{}
	for {
		n, errL := resp.Body.Read(buf)
		if n > 0 {
			if _, err := f.Write(buf[:n]); err != nil {
				return err
			}
			lidos += int64(n)
			if time.Since(ultimo) > 300*time.Millisecond {
				prog(lidos, resp.ContentLength)
				ultimo = time.Now()
			}
		}
		if errL == io.EOF {
			break
		}
		if errL != nil {
			return errL
		}
	}
	prog(lidos, resp.ContentLength)
	return nil
}

// garantirWinget devolve um winget que funciona, instalando-o se preciso.
// fase recebe o texto e o percentual (0-100) da preparacao.
func garantirWinget(log io.Writer, fase func(texto string, pos int)) (string, error) {
	if w, err := acharWinget(); err == nil {
		return w, nil
	}
	fmt.Fprintln(log, "winget ausente ou quebrado: instalando o Instalador de Aplicativo")
	pasta, err := os.MkdirTemp("", "wgtk-winget-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(pasta)

	mb := func(b int64) string { return strings.ReplaceAll(fmt.Sprintf("%.0f", float64(b)/1e6), ".", ",") }
	baixarFaixa := func(nome, rotulo string, ini, fim int) (string, error) {
		destino := filepath.Join(pasta, nome)
		err := baixar(releaseWinget+nome, destino, func(lidos, total int64) {
			pos, txt := ini, fmt.Sprintf("%s\n%s MB", rotulo, mb(lidos))
			if total > 0 {
				pos = ini + int(float64(fim-ini)*float64(lidos)/float64(total))
				txt = fmt.Sprintf("%s\n%s de %s MB", rotulo, mb(lidos), mb(total))
			}
			fase(txt, pos)
		})
		fmt.Fprintf(log, "> download %s: %v\n", nome, err)
		return destino, err
	}

	zipDeps, err := baixarFaixa("DesktopAppInstaller_Dependencies.zip", "Baixando as dependências do winget", 0, 25)
	if err != nil {
		return "", fmt.Errorf("não consegui baixar o winget: %w", err)
	}
	pacote, err := baixarFaixa("Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle", "Baixando o winget", 25, 85)
	if err != nil {
		return "", fmt.Errorf("não consegui baixar o winget: %w", err)
	}
	deps, err := extrairDependencias(zipDeps, pasta, arquiteturaDoWindows())
	if err != nil {
		return "", err
	}
	fase("Instalando o winget no Windows...\n(pode levar alguns minutos)", 90)
	args := argsDism(pacote, deps)
	fmt.Fprintf(log, "> dism %s\n", strings.Join(args, " "))
	cmd := exec.Command(filepath.Join(os.Getenv("SystemRoot"), "System32", "dism.exe"), args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: CREATE_NO_WINDOW}
	saida, errDism := cmd.CombinedOutput()
	fmt.Fprintf(log, "%s\n< dism: %v\n", strings.TrimSpace(string(saida)), errDism)
	if w, err := acharWinget(); err == nil {
		fmt.Fprintf(log, "winget instalado: %s\n", w)
		return w, nil
	}
	if errDism != nil {
		return "", fmt.Errorf("o Windows recusou instalar o winget (dism: %v)", errDism)
	}
	return "", errors.New("o winget foi instalado, mas não respondeu; reinicie o Windows e rode de novo")
}
