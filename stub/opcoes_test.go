package main

import (
	"bytes"
	"encoding/binary"
	"reflect"
	"strings"
	"testing"
)

func comOpcoes(base []byte, linhas ...string) []byte {
	corpo := strings.Join(linhas, "\n")
	var b bytes.Buffer
	b.Write(base)
	b.WriteString(corpo)
	var n [4]byte
	binary.LittleEndian.PutUint32(n[:], uint32(len(corpo)))
	b.Write(n[:])
	b.WriteString(magicoOpcoes)
	return b.Bytes()
}

func linha(id, escopo, letras, versao, local string) string {
	return strings.Join([]string{id, escopo, letras, versao, local}, "\t")
}

func TestSemBlocoDeOpcoesNadaMuda(t *testing.T) {
	d := []byte("MZ-exe-antigo-sem-bloco")
	opc, n, err := lerOpcoes(bytes.NewReader(d), int64(len(d)))
	if err != nil || opc != nil || n != 0 {
		t.Fatalf("sem bloco: %v %v %v", opc, n, err)
	}
	if _, n, err := lerOpcoes(bytes.NewReader(nil), 0); err != nil || n != 0 {
		t.Fatalf("arquivo vazio: %v %v", n, err)
	}
	// O anexo de ids antigo (WGTKEXT1) sem bloco de opcoes continua lendo igual.
	com := comAnexo("MZ", "Zz.App1", "Zz.App2")
	if _, n, err := lerOpcoes(bytes.NewReader(com), int64(len(com))); err != nil || n != 0 {
		t.Fatalf("anexo antigo: %v %v", n, err)
	}
	ids, err := lerAnexo(bytes.NewReader(com), int64(len(com)))
	if err != nil || len(ids) != 2 {
		t.Fatalf("anexo antigo: %v %v", ids, err)
	}
}

func TestLeOpcoesCompletas(t *testing.T) {
	d := comOpcoes([]byte("MZ"),
		linha("7zip.7zip", "", "", "23.01", ""),
		linha("Zz.App", "machine", "fi", "1.2.3-beta+4", `C:\Teste\App (x64)`),
		linha("Zz.Vazia", "", "", "", ""))
	opc, n, err := lerOpcoes(bytes.NewReader(d), int64(len(d)))
	if err != nil {
		t.Fatal(err)
	}
	if n != int64(len(d)-2) {
		t.Fatalf("tamanho do bloco = %d", n)
	}
	want := map[string]Opcoes{
		"7zip.7zip": {Versao: "23.01"},
		"zz.app":    {Escopo: "machine", Forcar: true, Interativo: true, Versao: "1.2.3-beta+4", Local: `C:\Teste\App (x64)`},
	}
	if !reflect.DeepEqual(opc, want) {
		t.Fatalf("opcoes = %#v", opc)
	}
}

// Anexo de ids (WGTKEXT1) e bloco de opcoes juntos: o bloco e o ultimo.
func TestOpcoesDepoisDoAnexoDeIds(t *testing.T) {
	base := comAnexo("MZ", "Zz.App1", "Zz.App2")
	d := comOpcoes(base, linha("Zz.App2", "user", "f", "", ""))
	opc, bloco, err := lerOpcoes(bytes.NewReader(d), int64(len(d)))
	if err != nil || bloco == 0 || opc["zz.app2"].Escopo != "user" || !opc["zz.app2"].Forcar {
		t.Fatalf("%v %v %v", opc, bloco, err)
	}
	ids, err := lerAnexo(bytes.NewReader(d), int64(len(d))-bloco)
	if err != nil || len(ids) != 2 || ids[1] != "Zz.App2" {
		t.Fatalf("ids = %v %v", ids, err)
	}
}

func TestOpcoesMaliciosasRecusamOArquivo(t *testing.T) {
	ruins := map[string]string{
		"pasta com aspas":        linha("Zz.App", "", "", "", `C:\A"B`),
		"pasta com %":            linha("Zz.App", "", "", "", `C:\%TEMP%\x`),
		"pasta com ^":            linha("Zz.App", "", "", "", `C:\a^b`),
		"pasta com &":            linha("Zz.App", "", "", "", `C:\a&calc`),
		"pasta com |":            linha("Zz.App", "", "", "", `C:\a|b`),
		"pasta com <":            linha("Zz.App", "", "", "", `C:\a<b`),
		"pasta com >":            linha("Zz.App", "", "", "", `C:\a>b`),
		"pasta com crase":        linha("Zz.App", "", "", "", "C:\\a`b"),
		"pasta com $":            linha("Zz.App", "", "", "", `C:\$env`),
		"pasta com ;":            linha("Zz.App", "", "", "", `C:\a;b`),
		"pasta com ponto-ponto":  linha("Zz.App", "", "", "", `C:\a\..\b`),
		"pasta relativa":         linha("Zz.App", "", "", "", `a\b`),
		"pasta UNC":              linha("Zz.App", "", "", "", `\\srv\x`),
		"pasta so o disco":       linha("Zz.App", "", "", "", `C:\`),
		"pasta com barra final":  linha("Zz.App", "", "", "", `C:\a\`),
		"pasta reservada":        linha("Zz.App", "", "", "", `C:\nul`),
		"pasta longa":            linha("Zz.App", "", "", "", `C:\`+strings.Repeat("a", 250)),
		"segmento com ponto fim": linha("Zz.App", "", "", "", `C:\a.\b`),
		"versao com espaco":      linha("Zz.App", "", "", "1 2", ""),
		"versao com hifen":       linha("Zz.App", "", "", "--force", ""),
		"versao longa":           linha("Zz.App", "", "", strings.Repeat("1", 41), ""),
		"escopo estranho":        linha("Zz.App", "all", "", "", ""),
		"letra estranha":         linha("Zz.App", "", "x", "", ""),
		"id com espaco":          linha("Zz App", "", "", "", ""),
		"id com aspas":           linha(`Zz."App`, "", "", "", ""),
		"campos a menos":         "Zz.App\tuser",
		"campos a mais":          linha("Zz.App", "", "", "", "") + "\tx",
		"linha gigante":          linha("Zz.App", "", "", "", "C:\\"+strings.Repeat("a", 500)),
	}
	for nome, l := range ruins {
		d := comOpcoes([]byte("MZ"), l)
		if _, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d))); err == nil {
			t.Errorf("%s: deveria recusar", nome)
		}
	}
}

func TestOpcoesLimites(t *testing.T) {
	d := comOpcoes([]byte("MZ"), linha("Zz.App", "", "", "1", ""))
	binary.LittleEndian.PutUint32(d[len(d)-12:], 1<<30)
	if _, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d))); err == nil {
		t.Fatal("tamanho absurdo deveria falhar")
	}
	binary.LittleEndian.PutUint32(d[len(d)-12:], 9999)
	if _, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d))); err == nil {
		t.Fatal("tamanho maior que o arquivo deveria falhar")
	}
	var muitas []string
	for i := 0; i <= maxOpcoesIDs; i++ {
		muitas = append(muitas, linha("Zz.App", "", "", "1", ""))
	}
	d = comOpcoes([]byte("MZ"), muitas...)
	if _, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d))); err == nil {
		t.Fatal("linhas demais deveriam falhar")
	}
	// No limite exato passa.
	d = comOpcoes([]byte("MZ"), muitas[:maxOpcoesIDs]...)
	if _, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d))); err != nil {
		t.Fatalf("no limite deveria passar: %v", err)
	}
}

func TestLocalValido(t *testing.T) {
	bons := []string{`C:\Teste\App`, `D:\Meus Programas\7-Zip (x64)`, `c:\Usuário\Programação`, `E:\a_b\c.d\e+f`}
	for _, l := range bons {
		if !localValido(l) {
			t.Errorf("%q deveria valer", l)
		}
	}
	ruins := []string{"", `C:`, `C:\`, `C:\ a`, `C:\a `, `C:\.`, `C:\a\\b`, `C:/a`, `C:\a\b\`, "C:\\a\nb", "C:\\a\tb", `C:\a'b`, `C:\a!b`, `C:\a*b`, `C:\a?b`, `C:\a:b`, `C:\CON.txt`}
	for _, l := range ruins {
		if localValido(l) {
			t.Errorf("%q nao deveria valer", l)
		}
	}
}

func TestAplicarOpcoesPorIdSemMaiuscula(t *testing.T) {
	apps := []App{{ID: "7zip.7zip"}, {ID: "Zz.Outro"}}
	aplicarOpcoes(apps, map[string]Opcoes{"7zip.7zip": {Versao: "23.01"}, "nao.existe": {Forcar: true}})
	if apps[0].Opc.Versao != "23.01" || !apps[1].Opc.vazia() {
		t.Fatalf("%#v", apps)
	}
}

func TestArgsInstalarPadraoNaoMudou(t *testing.T) {
	got := argsInstalar(App{ID: "Zz.App"}, true)
	want := []string{"install", "--id", "Zz.App", "--exact", "--source", "winget",
		"--accept-source-agreements", "--accept-package-agreements", "--disable-interactivity", "--silent"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
	got = argsInstalar(App{ID: "Zz.App", Source: "msstore", Locale: "pt-BR"}, false, "--scope", "machine")
	want = []string{"install", "--id", "Zz.App", "--exact", "--source", "msstore",
		"--accept-source-agreements", "--accept-package-agreements", "--disable-interactivity",
		"--locale", "pt-BR", "--scope", "machine"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
}

func TestArgsInstalarComOpcoes(t *testing.T) {
	app := App{ID: "Zz.App", Opc: Opcoes{Versao: "23.01", Escopo: "user", Local: `C:\Teste\App`, Forcar: true}}
	got := argsInstalar(app, true)
	want := []string{"install", "--id", "Zz.App", "--exact", "--source", "winget",
		"--accept-source-agreements", "--accept-package-agreements", "--disable-interactivity", "--silent",
		"--version", "23.01", "--scope", "user", "--location", `C:\Teste\App`, "--force"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
	// Interativo tira --silent e --disable-interactivity, so deste programa.
	got = argsInstalar(App{ID: "Zz.App", Opc: Opcoes{Interativo: true}}, true)
	for _, a := range got {
		if a == "--silent" || a == "--disable-interactivity" {
			t.Fatalf("interativo nao pode ter %s: %v", a, got)
		}
	}
	if got[len(got)-1] != "--interactive" {
		t.Fatalf("%v", got)
	}
}

// Mesmas linhas que tests/opcoes.test.js gera no site (BLOCO_ESPERADO): o que o
// navegador escreve tem que ser o que o Go le.
func TestFormatoDoSiteBateComOGo(t *testing.T) {
	site := "7zip.7zip\tuser\tf\t23.01\tC:\\Teste\\App\nGit.Git\t\ti\t\t"
	d := comOpcoes([]byte("MZ"), strings.Split(site, "\n")...)
	opc, _, err := lerOpcoes(bytes.NewReader(d), int64(len(d)))
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]Opcoes{
		"7zip.7zip": {Escopo: "user", Forcar: true, Versao: "23.01", Local: `C:\Teste\App`},
		"git.git":   {Interativo: true},
	}
	if !reflect.DeepEqual(opc, want) {
		t.Fatalf("%#v", opc)
	}
}
