package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func criar(t *testing.T, caminho string, bytes int) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(caminho), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(caminho, make([]byte, bytes), 0o644); err != nil {
		t.Fatal(err)
	}
}

func tam(p string) int64 {
	if i, err := os.Stat(p); err == nil {
		return i.Size()
	}
	return 0
}

func TestPastaDoPacoteAcha(t *testing.T) {
	r1, r2 := t.TempDir(), t.TempDir()
	criar(t, filepath.Join(r2, "Mikrotik.Winbox_Microsoft.Winget.Source_8wekyb3d8bbwe", "WinBox.exe"), 10)
	criar(t, filepath.Join(r2, "Mikrotik.WinboxBeta_Microsoft.Winget.Source_8wekyb3d8bbwe", "x.exe"), 10)
	got := pastaDoPacote([]string{r1, r2}, "mikrotik.winbox") // winget nao liga para maiuscula
	if filepath.Base(got) != "Mikrotik.Winbox_Microsoft.Winget.Source_8wekyb3d8bbwe" {
		t.Fatalf("achou %q", got)
	}
	if pastaDoPacote([]string{r1, r2}, "Outro.App") != "" {
		t.Fatal("achou pacote que nao existe")
	}
}

func TestPacoteQueNaoExisteNaoEPortatil(t *testing.T) {
	if d := decidir("", func(string) bool { return true }, tam); d != (decisao{}) {
		t.Fatalf("pasta vazia deveria nao fazer nada: %+v", d)
	}
}

func TestProgramaComJanelaGanhaAtalho(t *testing.T) {
	p := t.TempDir()
	criar(t, filepath.Join(p, "WinBox.exe"), 100)
	d := decidir(p, func(string) bool { return true }, tam)
	if filepath.Base(d.Atalho) != "WinBox.exe" || !strings.Contains(d.Aviso, "atalho criado") {
		t.Fatalf("%+v", d)
	}
}

func TestSoLinhaDeComandoNaoGanhaAtalhoMasAvisa(t *testing.T) {
	p := t.TempDir()
	criar(t, filepath.Join(p, "fuse.exe"), 100)
	d := decidir(p, func(string) bool { return false }, tam)
	if d.Atalho != "" || !strings.Contains(d.Aviso, "linha de comando") || !strings.HasSuffix(d.Aviso, "digite fuse") {
		t.Fatalf("%+v", d)
	}
}

func TestVariosExecutaveisFicaComOMaisRasoEMaior(t *testing.T) {
	p := t.TempDir()
	criar(t, filepath.Join(p, "sub", "ajuda.exe"), 900) // maior, mas mais fundo
	criar(t, filepath.Join(p, "app.exe"), 300)
	criar(t, filepath.Join(p, "atualizador.exe"), 50)
	d := decidir(p, func(string) bool { return true }, tam)
	if filepath.Base(d.Atalho) != "app.exe" {
		t.Fatalf("escolheu %q", d.Atalho)
	}
}

func TestNaoDesceMaisQueDoisNiveis(t *testing.T) {
	p := t.TempDir()
	criar(t, filepath.Join(p, "a", "b", "c", "fundo.exe"), 10)
	if len(executaveis(p)) != 0 {
		t.Fatal("desceu demais")
	}
	criar(t, filepath.Join(p, "a", "b", "ok.exe"), 10)
	if len(executaveis(p)) != 1 {
		t.Fatal("deveria ler ate dois niveis")
	}
}

func TestNomeDoAtalho(t *testing.T) {
	casos := []struct{ nome, id, produto, exe, quer string }{
		{"WinBox", "Mikrotik.Winbox", "", `C:\x\WinBox.exe`, "WinBox"},
		{"Mikrotik.Winbox", "Mikrotik.Winbox", "WinBox 4", `C:\x\WinBox.exe`, "WinBox 4"}, // extra: usa o produto
		{"mikrotik.winbox", "Mikrotik.Winbox", "", `C:\x\WinBox.exe`, "WinBox"},           // sem produto: nome do arquivo
		{`A/B:C*?"<>|`, "X.Y", "", `C:\x\z.exe`, "ABC"},                                   // caracteres proibidos saem
		{"Mikrotik.Winbox", "Mikrotik.Winbox", `Pro:duct`, `C:\x\WinBox.exe`, "Product"},
	}
	for _, c := range casos {
		if got := nomeDoAtalho(c.nome, c.id, c.produto, filepath.FromSlash(strings.ReplaceAll(c.exe, `\`, "/"))); got != c.quer {
			t.Errorf("nomeDoAtalho(%q,%q,%q) = %q, quer %q", c.nome, c.id, c.produto, got, c.quer)
		}
	}
}

func TestAtalhoDePortatilDoUsuarioFicaNoMenuDoUsuario(t *testing.T) {
	sep := string(filepath.Separator)
	raiz := t.TempDir()
	pf := filepath.Join(raiz, "Program Files")
	pd := filepath.Join(raiz, "ProgramData")
	ad := filepath.Join(raiz, "Users", "ana", "AppData", "Roaming")
	la := filepath.Join(raiz, "Users", "ana", "AppData", "Local")
	menu := filepath.Join("Microsoft", "Windows", "Start Menu", "Programs")
	casos := []struct {
		alvo, quer string
	}{
		{filepath.Join(la, "Microsoft", "WinGet", "Packages", "Mikrotik.Winbox_x", "WinBox.exe"), filepath.Join(ad, menu)},
		{filepath.Join(pf, "WinGet", "Packages", "Mikrotik.Winbox_x", "WinBox.exe"), filepath.Join(pd, menu)},
		{strings.ToUpper(filepath.Join(pf, "WinGet", "x.exe")), filepath.Join(pd, menu)}, // Windows nao liga para maiuscula
		{filepath.Join(raiz, "Program Files Evil", "x.exe"), filepath.Join(ad, menu)},    // prefixo sem separador nao conta
		{filepath.Join(pf, "..", "Users", "x.exe"), filepath.Join(ad, menu)},             // ".." sai do Program Files
	}
	for _, c := range casos {
		if got := pastaDoMenu(c.alvo, pf+sep, pd, ad); got != c.quer {
			t.Errorf("%s: menu %q, queria %q", c.alvo, got, c.quer)
		}
	}
	if got := pastaDoMenu(filepath.Join(la, "x.exe"), pf, pd, ""); got != "" {
		t.Errorf("sem APPDATA devolveu %q", got)
	}
	if got := pastaDoMenu(filepath.Join(pf, "x.exe"), "", pd, ad); got != filepath.Join(ad, menu) {
		t.Errorf("sem ProgramFiles devolveu %q", got)
	}
}
