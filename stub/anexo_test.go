package main

import (
	"bytes"
	"encoding/binary"
	"strings"
	"testing"
)

func comAnexo(exe string, ids ...string) []byte {
	corpo := strings.Join(ids, "\n")
	var b bytes.Buffer
	b.WriteString(exe)
	b.WriteString(corpo)
	var n [4]byte
	binary.LittleEndian.PutUint32(n[:], uint32(len(corpo)))
	b.Write(n[:])
	b.WriteString(magicoAnexo)
	return b.Bytes()
}

func TestSemAnexoNaoMudaNada(t *testing.T) {
	d := []byte("MZ-um-exe-qualquer-sem-nada-no-fim")
	ids, err := lerAnexo(bytes.NewReader(d), int64(len(d)))
	if err != nil || ids != nil {
		t.Fatalf("sem anexo: %v %v", ids, err)
	}
	ids, err = lerAnexo(bytes.NewReader(nil), 0)
	if err != nil || ids != nil {
		t.Fatalf("arquivo vazio: %v %v", ids, err)
	}
}

func TestLeAnexo(t *testing.T) {
	d := comAnexo("MZ-binario", "Zz.App1", "Zz.App2", "ReceitaFederaldoBrasil.SpedContábil")
	ids, err := lerAnexo(bytes.NewReader(d), int64(len(d)))
	if err != nil || len(ids) != 3 || ids[2] != "ReceitaFederaldoBrasil.SpedContábil" {
		t.Fatalf("%v %v", ids, err)
	}
}

func TestAnexoCorrompidoEhRecusado(t *testing.T) {
	d := comAnexo("MZ", "A.B")
	binary.LittleEndian.PutUint32(d[len(d)-12:], 1<<30) // tamanho absurdo
	if _, err := lerAnexo(bytes.NewReader(d), int64(len(d))); err == nil {
		t.Fatal("tamanho absurdo deveria falhar")
	}
	binary.LittleEndian.PutUint32(d[len(d)-12:], 999) // maior que o arquivo
	if _, err := lerAnexo(bytes.NewReader(d), int64(len(d))); err == nil {
		t.Fatal("tamanho maior que o arquivo deveria falhar")
	}
}

func TestAnexoComMuitosProgramasPassaDoLimiteDoNome(t *testing.T) {
	var ids []string
	for i := 0; i < 300; i++ {
		ids = append(ids, "Fabricante.ProgramaComNomeBemLongo"+strings.Repeat("x", i%7)+string(rune('A'+i%26))+strings.Repeat("9", i/26))
	}
	d := comAnexo("MZ", ids...)
	lidos, err := lerAnexo(bytes.NewReader(d), int64(len(d)))
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := configDe("win-auto_1s0.exe", catTeste, lidos)
	if err != nil || len(cfg.Apps) != 300 {
		t.Fatalf("esperava 300 programas do anexo: %v (%d)", err, len(cfg.Apps))
	}
}

func TestAnexoSozinhoSemAppTestadoFunciona(t *testing.T) {
	cfg, err := configDe("win-auto_1i0.exe", catTeste, []string{"Zz.Unico"})
	if err != nil || len(cfg.Apps) != 1 || cfg.Apps[0].ID != "Zz.Unico" || cfg.Silent {
		t.Fatalf("%v %+v", err, cfg)
	}
}

func TestAnexoHostilEBarrado(t *testing.T) {
	for _, id := range []string{"A.B; calc", "A.B\" --source x", "A B", "-rf", "a|b", "A.B&calc", strings.Repeat("A", maxIDExtra+1)} {
		if _, err := configDe("win-auto_1s0.exe", catTeste, []string{id}); err == nil {
			t.Errorf("id hostil passou pelo anexo: %q", id)
		}
	}
}

func TestAnexoNaoDuplicaComNomeNemEntreSi(t *testing.T) {
	nome := "win-auto_1s0_" + b32id("Zz.App")
	cfg, err := configDe(nome+".exe", catTeste, []string{"zz.app", "Outro.App", "OUTRO.app"})
	if err != nil || len(cfg.Apps) != 2 {
		t.Fatalf("%v %+v", err, cfg.Apps)
	}
}
