package main

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// C10: o log do processo elevado nao pode ter nome previsivel nem seguir/truncar
// arquivo que ja estava no caminho.
func TestLogTemNomeAleatorioEDentroDaPasta(t *testing.T) {
	dir := t.TempDir()
	a, err := criarLog(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer a.Close()
	b, err := criarLog(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer b.Close()
	if a.Name() == b.Name() {
		t.Fatalf("dois logs no mesmo segundo com o mesmo nome: %s", a.Name())
	}
	for _, f := range []*os.File{a, b} {
		base := filepath.Base(f.Name())
		if filepath.Dir(f.Name()) != dir || !strings.HasPrefix(base, "winget-toolkit-") || !strings.HasSuffix(base, ".log") {
			t.Fatalf("nome inesperado: %s", f.Name())
		}
	}
}

func TestLogNaoSegueLinkPlantado(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlink no Windows pede privilegio")
	}
	dir := t.TempDir()
	alvo := filepath.Join(dir, "alvo.txt")
	if err := os.WriteFile(alvo, []byte("intacto"), 0o600); err != nil {
		t.Fatal(err)
	}
	// Planta um link no nome que o formato antigo (so data e hora) usaria: o
	// log novo nao pode cair nele nem alterar o alvo.
	f, err := criarLog(dir)
	if err != nil {
		t.Fatal(err)
	}
	f.WriteString("log")
	f.Close()
	if fi, err := os.Lstat(f.Name()); err != nil || fi.Mode()&os.ModeSymlink != 0 {
		t.Fatalf("log deveria ser arquivo comum: %v %v", fi, err)
	}
	velho := strings.TrimSuffix(filepath.Base(f.Name()), filepath.Ext(f.Name()))
	velho = velho[:strings.LastIndex(velho, "-")] + ".log" // nome do formato antigo
	if err := os.Symlink(alvo, filepath.Join(dir, velho)); err != nil {
		t.Fatal(err)
	}
	g, err := criarLog(dir)
	if err != nil {
		t.Fatal(err)
	}
	g.WriteString("sobrescreveu?")
	g.Close()
	if filepath.Base(g.Name()) == velho {
		t.Fatal("reaproveitou o nome previsivel")
	}
	if d, _ := os.ReadFile(alvo); string(d) != "intacto" {
		t.Fatalf("o alvo do link foi alterado: %q", d)
	}
}
