package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// montar replica montarExe() do site em Go, para testar o parser isolado.
func montar(stub []byte, json string) []byte {
	var b bytes.Buffer
	b.Write(stub)
	b.WriteString(json)
	t := make([]byte, 4)
	binary.LittleEndian.PutUint32(t, uint32(len(json)))
	b.Write(t)
	b.WriteString(magic)
	return b.Bytes()
}

func parse(t *testing.T, dados []byte) (Config, error) {
	t.Helper()
	return parseConfig(bytes.NewReader(dados), int64(len(dados)))
}

func TestLeConfigValida(t *testing.T) {
	stub := bytes.Repeat([]byte{0x4D, 0x5A, 0x90, 0x00}, 1000) // "MZ..." de mentira
	cfg, err := parse(t, montar(stub, `{"v":1,"silent":true,"apps":[{"id":"7zip.7zip","name":"7-Zip","source":"winget"},{"id":"9NKSQGP7F2NH","name":"WhatsApp","source":"msstore"}]}`))
	if err != nil {
		t.Fatal(err)
	}
	if !cfg.Silent || len(cfg.Apps) != 2 || cfg.Apps[1].Source != "msstore" {
		t.Fatalf("config lida errada: %+v", cfg)
	}
}

func TestAcentoNoNomeSobreviveAoUTF8(t *testing.T) {
	cfg, err := parse(t, montar([]byte("MZ"), `{"v":1,"apps":[{"id":"A.B","name":"Mídia & Criação"}]}`))
	if err != nil || cfg.Apps[0].Name != "Mídia & Criação" {
		t.Fatalf("nome com acento corrompido: %v %+v", err, cfg)
	}
}

func TestStubSemConfigDaMensagemClara(t *testing.T) {
	_, err := parse(t, []byte("MZ apenas o executavel, sem trailer"))
	if err == nil || !strings.Contains(err.Error(), "baixe de novo") {
		t.Fatalf("esperava erro orientando a baixar de novo, veio: %v", err)
	}
}

func TestTamanhoMaiorQueArquivoNaoEstoura(t *testing.T) {
	dados := montar([]byte("MZ"), `{"v":1,"apps":[{"id":"A.B"}]}`)
	binary.LittleEndian.PutUint32(dados[len(dados)-12:], 0xFFFFFFF0) // tamanho adulterado
	if _, err := parse(t, dados); err == nil {
		t.Fatal("tamanho adulterado deveria ser rejeitado")
	}
}

func TestIdHostilEhRejeitado(t *testing.T) {
	for _, id := range []string{"A.B --override x", `A"B`, "-h", "A.B;calc", ""} {
		j := `{"v":1,"apps":[{"id":` + strconvQuote(id) + `}]}`
		if _, err := parse(t, montar([]byte("MZ"), j)); err == nil {
			t.Errorf("id hostil aceito: %q", id)
		}
	}
}

func TestFonteDesconhecidaEhRejeitada(t *testing.T) {
	if _, err := parse(t, montar([]byte("MZ"), `{"v":1,"apps":[{"id":"A.B","source":"https://evil"}]}`)); err == nil {
		t.Fatal("fonte arbitraria aceita")
	}
}

func TestListaVaziaEhRejeitada(t *testing.T) {
	if _, err := parse(t, montar([]byte("MZ"), `{"v":1,"apps":[]}`)); err == nil {
		t.Fatal("lista vazia aceita")
	}
}

// Prova de ponta a ponta entre as duas linguagens: o MESMO montarExe() do
// site (JS, via node) gera o arquivo e o parser Go le. Se alguem mudar o
// formato de um lado so, este teste quebra.
func TestFormatoBateComOSite(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node nao disponivel")
	}
	dir := t.TempDir()
	saida := filepath.Join(dir, "x.exe")
	script := `
const fs=require("fs");const src=fs.readFileSync(process.argv[1],"utf8");
const i=src.indexOf("function montarExe(");let n=0,j=src.indexOf("{",i);
for(;j<src.length;j++){if(src[j]==="{")n++;else if(src[j]==="}"&&--n===0)break;}
const EXE_MAGIC="WGTKCFG1";const montarExe=eval("("+src.slice(i,j+1)+")");
const out=montarExe(new Uint8Array([0x4d,0x5a,1,2,3]),{v:1,silent:false,apps:[{id:"Notepad++.Notepad++",name:"Notepad++ ção",source:"winget"}]});
fs.writeFileSync(process.argv[2],Buffer.from(out));`
	cmd := exec.Command(node, "-e", script, "../src/js/app.js", saida)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("node falhou: %v\n%s", err, out)
	}
	dados, _ := os.ReadFile(saida)
	cfg, err := parse(t, dados)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Silent || cfg.Apps[0].ID != "Notepad++.Notepad++" || cfg.Apps[0].Name != "Notepad++ ção" {
		t.Fatalf("config do site lida errado: %+v", cfg)
	}
	if !bytes.HasPrefix(dados, []byte{0x4d, 0x5a, 1, 2, 3}) {
		t.Fatal("stub foi alterado pela montagem")
	}
}

func strconvQuote(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}
