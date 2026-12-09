package main

import (
	"bufio"
	"strings"
	"testing"
)

func TestFasesEmPortuguesEIngles(t *testing.T) {
	casos := []struct {
		linha string
		texto string
		frac  float64
	}{
		{"Downloading https://dl.google.com/chrome.msi", "Baixando...", fracBaixando},
		{"Baixando https://github.com/ip7z/7zip/releases/download/26.06/7z2606-x64.msi", "Baixando...", fracBaixando},
		{"  ██████████████▒▒▒▒▒▒  10.0 MB / 20.0 MB", "Baixando: 10,0 MB de 20,0 MB", 0.4},
		{"Successfully verified installer hash", "Download conferido", fracConferido},
		{"Hash do instalador verificado com êxito", "Download conferido", fracConferido},
		{"Starting package install...", "Instalando... (alguns programas levam minutos)", fracInstalando},
		{"Iniciando a instalação do pacote...", "Instalando... (alguns programas levam minutos)", fracInstalando},
		{"Successfully installed", "Instalado", 1},
		{"Instalado com êxito", "Instalado", 1},
		{"  ████████▒▒▒▒▒▒▒▒▒▒▒▒  40%", "Progresso: 40%", 0.33},
	}
	for _, c := range casos {
		f, ok := InterpretarLinha(c.linha)
		if !ok || f.Texto != c.texto || f.Frac-c.frac > 0.001 || c.frac-f.Frac > 0.001 {
			t.Errorf("%q -> %+v ok=%v; queria %q %.2f", c.linha, f, ok, c.texto, c.frac)
		}
	}
	for _, l := range []string{"", "This application is licensed to you by its owner.", "Version 3.0.24", "Found VLC media player [VideoLAN.VLC]"} {
		if _, ok := InterpretarLinha(l); ok {
			t.Errorf("linha sem fase reconhecida: %q", l)
		}
	}
}

func TestTamanhoComUnidadesDiferentes(t *testing.T) {
	f, ok := InterpretarLinha("512 KB / 2.00 MB")
	if !ok || f.Frac < 0.22 || f.Frac > 0.23 {
		t.Fatalf("512 KB de 2 MB = 25%% do download: %+v", f)
	}
}

func TestPercentualGeral(t *testing.T) {
	if p := PercentualGeral(0, 4, 0); p != 0 {
		t.Error(p)
	}
	if p := PercentualGeral(1, 4, 0.5); p != 37 {
		t.Error(p)
	}
	if p := PercentualGeral(3, 4, 1); p != 100 {
		t.Error(p)
	}
	if p := PercentualGeral(0, 0, 0); p != 100 {
		t.Error(p)
	}
}

func TestBarraNaoVoltaNoMesmoApp(t *testing.T) {
	var e Estado
	e.Mostrar("Instalando 1 de 2", "a", 40)
	e.Mostrar("Instalando 1 de 2", "b", 10)
	if _, _, pos, _, _ := e.Ler(); pos != 40 {
		t.Fatalf("barra voltou: %d", pos)
	}
	e.Mostrar("Instalando 2 de 2", "c", 50)
	e.PedirCancelamento()
	e.Terminar()
	instr, det, pos, _, fim := e.Ler()
	if instr != "Instalando 2 de 2" || det != "c" || pos != 50 || !fim || !e.Cancelado() {
		t.Fatal(instr, det, pos, fim)
	}
}

func TestDividirLinhasComRetornoDeCarro(t *testing.T) {
	s := bufio.NewScanner(strings.NewReader("Baixando x\r\n  1 MB / 2 MB\r  2 MB / 2 MB\r\nInstalado com êxito"))
	s.Split(DividirLinhas)
	var linhas []string
	for s.Scan() {
		if s.Text() != "" {
			linhas = append(linhas, s.Text())
		}
	}
	if len(linhas) != 4 || linhas[2] != "  2 MB / 2 MB" || linhas[3] != "Instalado com êxito" {
		t.Fatalf("%q", linhas)
	}
}

func TestFaseDownloadEURL(t *testing.T) {
	if f := FaseDownload(57_300_000); f.Texto != "Baixando 54,6 MB..." || f.Frac != fracBaixando {
		t.Fatalf("%+v", f)
	}
	if u := URLDoDownload("Downloading https://download.videolan.org/vlc-3.0.24-win64.msi"); u != "https://download.videolan.org/vlc-3.0.24-win64.msi" {
		t.Fatal(u)
	}
	if u := URLDoDownload("Baixando..."); u != "" {
		t.Fatal(u)
	}
}

func TestPlural(t *testing.T) {
	if p := Plural(1, "programa ficou de fora", "programas ficaram de fora"); p != "1 programa ficou de fora" {
		t.Fatal(p)
	}
	if p := Plural(2, "programa ficou de fora", "programas ficaram de fora"); p != "2 programas ficaram de fora" {
		t.Fatal(p)
	}
}
