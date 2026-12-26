package main

// Programa portatil (zip ou .exe solto, como o WinBox): o winget so extrai a
// pasta e poe um apelido no PATH, sem atalho no menu Iniciar. Aqui ficam as
// decisoes (codigo puro, testavel no Linux); o que depende do Windows (ler o
// executavel e gravar o .lnk) esta em atalho_windows.go. A versao PowerShell do
// mesmo comportamento, para o .bat e o .ps1, e PS_ATALHO_PORTATIL em apps.js.

import (
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// profundidadeMax: o winget extrai o zip na raiz da pasta do pacote; alguns
// zips trazem uma subpasta. Mais fundo que isso nao e o programa principal.
const profundidadeMax = 2

// pastaDoPacote acha "<id>_<fonte>" dentro das pastas de pacotes do winget.
func pastaDoPacote(raizes []string, id string) string {
	prefixo := strings.ToLower(id) + "_"
	for _, raiz := range raizes {
		itens, err := os.ReadDir(raiz)
		if err != nil {
			continue
		}
		for _, it := range itens {
			if it.IsDir() && strings.HasPrefix(strings.ToLower(it.Name()), prefixo) {
				return filepath.Join(raiz, it.Name())
			}
		}
	}
	return ""
}

// executaveis lista os .exe da pasta, ate profundidadeMax niveis.
func executaveis(pasta string) []string {
	var exes []string
	filepath.WalkDir(pasta, func(caminho string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		rel, _ := filepath.Rel(pasta, caminho)
		if d.IsDir() {
			if rel != "." && strings.Count(rel, string(filepath.Separator)) >= profundidadeMax {
				return filepath.SkipDir
			}
			return nil
		}
		if strings.EqualFold(filepath.Ext(caminho), ".exe") {
			exes = append(exes, caminho)
		}
		return nil
	})
	return exes
}

// escolherPrincipal fica com o executavel mais raso e, no empate, o maior.
func escolherPrincipal(exes []string, tamanho func(string) int64) string {
	if len(exes) == 0 {
		return ""
	}
	ord := append([]string(nil), exes...)
	sort.SliceStable(ord, func(i, j int) bool {
		di, dj := strings.Count(ord[i], string(filepath.Separator)), strings.Count(ord[j], string(filepath.Separator))
		if di != dj {
			return di < dj
		}
		return tamanho(ord[i]) > tamanho(ord[j])
	})
	return ord[0]
}

// nomeDoAtalho usa o nome do app; sem nome amigavel (extras do catalogo
// completo, em que Name == ID), cai no nome do produto do executavel e, por
// fim, no nome do arquivo. Caracteres proibidos em nome de arquivo saem.
func nomeDoAtalho(nome, id, produto, exe string) string {
	limpa := func(s string) string {
		return strings.TrimSpace(strings.Map(func(r rune) rune {
			if strings.ContainsRune(`\/:*?"<>|`, r) {
				return -1
			}
			return r
		}, s))
	}
	if nome != "" && !strings.EqualFold(nome, id) {
		if n := limpa(nome); n != "" {
			return n
		}
	}
	if n := limpa(produto); n != "" {
		return n
	}
	return strings.TrimSuffix(filepath.Base(exe), filepath.Ext(exe))
}

// pastaDoMenu escolhe onde fica o atalho. Menu Iniciar de todos os usuarios so
// para programa em %ProgramFiles% (so Administrador altera); portatil em
// %LOCALAPPDATA% (o normal do winget) vai para o menu do usuario atual, senao
// outra conta abriria um .exe que este usuario pode trocar. Devolve "" sem
// pasta do usuario. O mesmo criterio esta em PS_ATALHO_PORTATIL (apps.js).
func pastaDoMenu(alvo, programFiles, programData, appData string) string {
	sub := filepath.Join("Microsoft", "Windows", "Start Menu", "Programs")
	if programFiles != "" && programData != "" && dentroDe(alvo, programFiles) {
		return filepath.Join(programData, sub)
	}
	if appData == "" {
		return ""
	}
	return filepath.Join(appData, sub)
}

// dentroDe compara sem diferenciar maiusculas (como o Windows), depois de
// limpar "..": "C:\Program Files Evil\x.exe" nao esta em "C:\Program Files".
func dentroDe(caminho, pasta string) bool {
	sep := string(filepath.Separator)
	base := strings.ToLower(strings.TrimRight(filepath.Clean(pasta), sep)) + sep
	return strings.HasPrefix(strings.ToLower(filepath.Clean(caminho)), base)
}

// decisao diz o que fazer com um pacote recem instalado.
type decisao struct {
	Atalho string // executavel com janela para apontar o atalho ("" se nao houver)
	Aviso  string // texto para o resumo ("" se o pacote nao for portatil)
}

// decidir recebe a pasta do pacote e as ferramentas do sistema (injetadas para
// o teste rodar fora do Windows).
func decidir(pasta string, comJanela func(string) bool, tamanho func(string) int64) decisao {
	if pasta == "" {
		return decisao{}
	}
	exes := executaveis(pasta)
	if len(exes) == 0 {
		return decisao{}
	}
	var janelas []string
	for _, e := range exes {
		if comJanela(e) {
			janelas = append(janelas, e)
		}
	}
	if len(janelas) == 0 {
		nome := strings.TrimSuffix(filepath.Base(exes[0]), filepath.Ext(exes[0]))
		return decisao{Aviso: "programa de linha de comando: abra um terminal novo e digite " + nome}
	}
	return decisao{Atalho: escolherPrincipal(janelas, tamanho), Aviso: "programa portatil: atalho criado no menu Iniciar"}
}
