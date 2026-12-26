package main

import (
	"os/exec"
	"reflect"
	"strconv"
	"strings"
	"testing"
)

var catTeste = map[int]App{
	1: {ID: "Google.Chrome", Name: "Google Chrome", Source: "winget"},
	2: {ID: "7zip.7zip", Name: "7-Zip", Source: "winget"},
	5: {ID: "9NKSQGP7F2NH", Name: "WhatsApp", Source: "msstore"},
	9: {ID: "Notepad++.Notepad++", Name: "Notepad++", Source: "winget"},
}

func ids(c Config) []string {
	var r []string
	for _, a := range c.Apps {
		r = append(r, a.ID)
	}
	return r
}

func TestLeListaDoNome(t *testing.T) {
	// "4" = bit 2 (app 2); "1" no 2o caractere = bit 5 (app 5)
	cfg, err := configDoNome(`C:\Users\x\Downloads\win-auto_1s41.exe`, catTeste)
	if err != nil {
		t.Fatal(err)
	}
	if !cfg.Silent || !reflect.DeepEqual(ids(cfg), []string{"7zip.7zip", "9NKSQGP7F2NH"}) {
		t.Fatalf("lido errado: %+v", cfg)
	}
}

func TestModoInterativo(t *testing.T) {
	cfg, err := configDoNome("win-auto_1i2.exe", catTeste) // "2" = bit 1 (app 1)
	if err != nil || cfg.Silent || ids(cfg)[0] != "Google.Chrome" {
		t.Fatalf("modo interativo lido errado: %v %+v", err, cfg)
	}
}

func TestNavegadorAcrescentaNumeroAoNome(t *testing.T) {
	for _, nome := range []string{"win-auto_1s41 (1).exe", "WIN-AUTO_1S41.EXE", "win-auto_1s41(2).exe"} {
		cfg, err := configDoNome(nome, catTeste)
		if err != nil || len(cfg.Apps) != 2 {
			t.Errorf("%q: %v %+v", nome, err, cfg)
		}
	}
}

func TestNomeRenomeadoDaMensagemClara(t *testing.T) {
	for _, nome := range []string{"instalador.exe", "win-auto.exe", "win-auto_.exe", "win-auto_1x41.exe"} {
		_, err := configDoNome(nome, catTeste)
		if err == nil || !strings.Contains(err.Error(), "Baixe de novo") {
			t.Errorf("%q: esperava erro orientando a baixar de novo, veio %v", nome, err)
		}
	}
}

func TestVersaoFuturaDoFormato(t *testing.T) {
	_, err := configDoNome("win-auto_2s41.exe", catTeste)
	if err == nil || !strings.Contains(err.Error(), "versão mais nova") {
		t.Fatalf("formato desconhecido deveria ser recusado: %v", err)
	}
}

func TestCodigoForaDoCatalogoEhPulado(t *testing.T) {
	// "6" = bits 1 e 2 (apps 1 e 2); "0" nada; "g" (16) = bit 4 do 3o caractere = codigo 14
	cfg, err := configDoNome("win-auto_1s60g.exe", catTeste)
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.Apps) != 2 || !reflect.DeepEqual(cfg.Ignorados, []int{14}) {
		t.Fatalf("esperava 2 apps e o 14 ignorado: %+v", cfg)
	}
}

func TestListaVaziaEhRejeitada(t *testing.T) {
	if _, err := configDoNome("win-auto_1s000.exe", catTeste); err == nil {
		t.Fatal("lista vazia aceita")
	}
}

func TestCatalogoHostilEhRecusado(t *testing.T) {
	hostil := map[int]App{1: {ID: "A.B --override x", Name: "x", Source: "winget"}}
	if _, err := configDoNome("win-auto_1s2.exe", hostil); err == nil {
		t.Fatal("id hostil aceito")
	}
	fonte := map[int]App{1: {ID: "A.B", Name: "x", Source: "https://evil"}}
	if _, err := configDoNome("win-auto_1s2.exe", fonte); err == nil {
		t.Fatal("fonte arbitraria aceita")
	}
}

func TestCatalogoGeradoEhValido(t *testing.T) {
	if len(catalogo) < 50 {
		t.Fatalf("catalogo gerado pequeno demais: %d", len(catalogo))
	}
	for n, a := range catalogo {
		if !idValido.MatchString(a.ID) || (a.Source != "winget" && a.Source != "msstore") || a.Name == "" {
			t.Errorf("app %d invalido: %+v", n, a)
		}
	}
}

// Ponta a ponta entre as duas linguagens: o nomeExe() do site (JS, via node)
// gera o nome a partir do catalogo real, e o Go le de volta os mesmos apps.
func TestNomeBateComOSite(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node nao disponivel")
	}
	script := `
const fs=require("fs");const src=fs.readFileSync(process.argv[1],"utf8");
const {APPS}=new Function(fs.readFileSync(process.argv[2],"utf8")+";return {APPS};")();
function extrair(nome){const i=src.indexOf("function "+nome+"(");let n=0,j=src.indexOf("{",i);
for(;j<src.length;j++){if(src[j]==="{")n++;else if(src[j]==="}"&&--n===0)break;}
return src.slice(i,j+1);}
const ALFABETO_32="0123456789abcdefghijklmnopqrstuv";
eval(extrair("codificarApps"));
const nomeExe=eval("("+extrair("nomeExe")+")");
const escolhidos=APPS.filter(a=>["Google.Chrome","Notepad++.Notepad++","9NKSQGP7F2NH","Microsoft.Office"].includes(a.id));
console.log(nomeExe(escolhidos,false)+"\n"+nomeExe(APPS,true)+"\n"+APPS.length);`
	out, err := exec.Command(node, "-e", script, "../src/js/app.js", "../src/js/apps.js").CombinedOutput()
	if err != nil {
		t.Fatalf("node falhou: %v\n%s", err, out)
	}
	nomes := strings.Fields(strings.TrimSpace(string(out)))
	cfg, err := configDoNome(nomes[0], catalogo)
	if err != nil {
		t.Fatal(err)
	}
	got := ids(cfg)
	want := []string{"Google.Chrome", "9NKSQGP7F2NH", "Notepad++.Notepad++", "Microsoft.Office"}
	if cfg.Silent || len(got) != 4 {
		t.Fatalf("nome do site lido errado (%s): %+v", nomes[0], cfg)
	}
	for _, w := range want {
		if !strings.Contains(strings.Join(got, ","), w) {
			t.Fatalf("faltou %s em %v", w, got)
		}
	}
	// O site so lista os apps ativos; o catalogo do .exe tem tambem os removidos
	// (para instaladores antigos), entao a comparacao e com o total do site.
	noSite, _ := strconv.Atoi(nomes[2])
	todos, err := configDoNome(nomes[1], catalogo)
	if err != nil || noSite == 0 || len(todos.Apps) != noSite || !todos.Silent {
		t.Fatalf("catalogo inteiro pelo nome: %v (%d de %d)", err, len(todos.Apps), noSite)
	}
	if len(nomes[1]) > 60 {
		t.Fatalf("nome com o catalogo inteiro ficou longo demais: %d caracteres", len(nomes[1]))
	}
}

// IDs da Receita Federal tem acento no winget (ReceitaFederaldoBrasil.SpedContábil):
// precisam passar. Espaco, aspas e simbolos de shell continuam barrados.
func TestIDComAcentoEIdioma(t *testing.T) {
	cat := map[int]App{
		1: {ID: "ReceitaFederaldoBrasil.SpedContábil", Name: "Sped", Source: "winget"},
		2: {ID: "RARLab.WinRAR", Name: "WinRAR", Source: "winget", Locale: "pt-BR"},
	}
	cfg, err := configDoNome("win-auto_1s6.exe", cat)
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.Apps) != 2 || cfg.Apps[1].Locale != "pt-BR" {
		t.Fatalf("apps lidos errado: %+v", cfg.Apps)
	}
	for _, ruim := range []string{"A.B C", "A.B\"", "A.B;rm", "A.B$x"} {
		if idValido.MatchString(ruim) {
			t.Errorf("id hostil aceito: %q", ruim)
		}
	}
	hostil := map[int]App{1: {ID: "A.B", Name: "x", Source: "winget", Locale: "pt-BR --override x"}}
	if _, err := configDoNome("win-auto_1s2.exe", hostil); err == nil {
		t.Fatal("idioma hostil aceito")
	}
}

// b32id codifica um id do jeito que o site faz (base 32 minuscula, sem preenchimento).
func b32id(id string) string {
	return strings.ToLower(b32.EncodeToString([]byte(id)))
}

func TestLeProgramasDoCatalogoCompleto(t *testing.T) {
	nome := `C:\Users\x\Downloads\win-auto_1s41_` + b32id("Mikrotik.Winbox") + "_" + b32id("Litenova.Fuse") + ".exe"
	cfg, err := configDoNome(nome, catTeste)
	if err != nil {
		t.Fatal(err)
	}
	quer := []string{"7zip.7zip", "9NKSQGP7F2NH", "Mikrotik.Winbox", "Litenova.Fuse"}
	if !reflect.DeepEqual(ids(cfg), quer) {
		t.Fatalf("ids = %v, quer %v", ids(cfg), quer)
	}
	ult := cfg.Apps[3]
	if ult.Source != "winget" || ult.Name != "Litenova.Fuse" {
		t.Fatalf("extra deveria ir pelo winget e mostrar o proprio id: %+v", ult)
	}
}

func TestSoCatalogoCompletoSemAppTestado(t *testing.T) {
	cfg, err := configDoNome("win-auto_1s0_"+b32id("Mikrotik.Winbox")+".exe", catTeste)
	if err != nil || !reflect.DeepEqual(ids(cfg), []string{"Mikrotik.Winbox"}) {
		t.Fatalf("so extra: %v %+v", err, cfg)
	}
}

func TestExtraEmMaiusculaPreservaOId(t *testing.T) {
	id := "Zz.MixedCase-App_1+2"
	cfg, err := configDoNome("WIN-AUTO_1S0_"+strings.ToUpper(b32id(id))+" (1).EXE", catTeste)
	if err != nil || ids(cfg)[0] != id {
		t.Fatalf("id mudou: %v %v", err, ids(cfg))
	}
}

// C12: extra (dado de fora) so com [A-Za-z0-9._+-]. Homoglifo grego/cirilico,
// acento, aspas tipograficas, controle e simbolos de shell sao recusados; os IDs
// com acento da Receita continuam passando pelo catalogo compilado
// (TestIDComAcentoEIdioma).
func TestExtraForaDoASCIIEBarrado(t *testing.T) {
	ruins := []string{
		"Gοogle.Chrome",                       // omicron grego
		"Gооgle.Chrome",                       // o cirilico
		"ReceitaFederaldoBrasil.SpedContábil", // acento: so pelo catalogo
		"Zz.Teste\u201dx", "Zz.Teste\u2019x", "Zz.Teste\u200bx", "Zz.Teste\u00a0x",
		"Zz.Teste\nx", "Zz.Teste\x00x", "Zz.Teste&calc", "Zz.Teste|x", "Zz.Teste^x",
		"Zz.Teste%PATH%", "Zz.Teste$(x)", "Zz.Teste`x", "_Zz.Teste", ".Zz",
	}
	for _, id := range ruins {
		_, err := configDoNome("win-auto_1s0_"+b32id(id)+".exe", catTeste)
		if err == nil || !strings.Contains(err.Error(), "inválido") {
			t.Errorf("extra %q passou: %v", id, err)
		}
		if _, err := configDe("win-auto_1s0.exe", catTeste, []string{id}); err == nil {
			t.Errorf("extra %q passou pelo anexo", id)
		}
	}
	for _, id := range []string{"Zz.Teste-1_2+3", "9NKSQGP7F2NX", "a.b.c"} {
		if _, err := configDe("win-auto_1s0.exe", catTeste, []string{id}); err != nil {
			t.Errorf("extra normal %q recusado: %v", id, err)
		}
	}
}

func TestExtraRepetidoOuJaTestadoNaoDuplica(t *testing.T) {
	nome := "win-auto_1s41_" + b32id("7ZIP.7zip") + "_" + b32id("X.Y") + "_" + b32id("x.y") + ".exe"
	cfg, err := configDoNome(nome, catTeste)
	if err != nil || !reflect.DeepEqual(ids(cfg), []string{"7zip.7zip", "9NKSQGP7F2NH", "X.Y"}) {
		t.Fatalf("duplicados: %v %v", err, ids(cfg))
	}
}

func TestExtraHostilEBarrado(t *testing.T) {
	for _, id := range []string{"A.B; calc", `A.B" --source x`, "A B", "-rf", "a|b", strings.Repeat("A", maxIDExtra+1)} {
		_, err := configDoNome("win-auto_1s0_"+b32id(id)+".exe", catTeste)
		if err == nil || !strings.Contains(err.Error(), "inválido") {
			t.Errorf("id %q passou: %v", id, err)
		}
	}
	// base 32 quebrada
	if _, err := configDoNome("win-auto_1s0_a1.exe", catTeste); err == nil {
		t.Error("base 32 invalida deveria falhar")
	}
}

func TestMuitosExtrasNaoTemTetoFixo(t *testing.T) {
	nome := "win-auto_1s0"
	for i := 0; i < 20; i++ {
		nome += "_" + b32id("Zz.App"+strconv.Itoa(i))
	}
	cfg, err := configDoNome(nome+".exe", catTeste)
	if err != nil || len(cfg.Apps) < 20 {
		t.Fatalf("20 extras deveriam passar: %v (%d apps)", err, len(cfg.Apps))
	}
}
