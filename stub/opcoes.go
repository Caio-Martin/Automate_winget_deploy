package main

// Opcoes por programa (escopo, pasta, forcar, interativo, versao), levadas no
// fim do .exe num bloco proprio e versionado. Codigo puro, testavel no Linux.
// Formato, espelhado em montarOpcoes() de src/js/app.js:
//
//	<.exe original>[<anexo WGTKEXT1>]<linhas><tamanho das linhas: uint32 little-endian>WGTKOPT1
//
// O "1" do magico e a versao do bloco: um formato novo troca o magico, e um .exe
// mais velho simplesmente nao o enxerga. Cada linha (UTF-8, separada por \n) tem
// 5 campos separados por TAB:
//
//	<id> TAB <escopo: user|machine|vazio> TAB <letras: f=forcar, i=interativo> TAB <versao> TAB <pasta>
//
// Tudo isso e dado de fora: nada vira argumento do winget sem passar pelos
// mesmos filtros do site (versaoValida e localValido abaixo). Uma linha
// fora do formato recusa o arquivo inteiro (melhor nao instalar do que instalar
// com a opcao errada). So vale no .exe de instalacao: nao existe .exe de atualizar.
//
// Sem bloco, o .exe se comporta como sempre (arquivo igual para todo mundo).

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
)

const (
	magicoOpcoes   = "WGTKOPT1"
	maxOpcoesBytes = 512 << 10 // 512 KiB: 2000 linhas de ate ~250 bytes cabem com folga
	maxOpcoesLinha = 400
	maxOpcoesIDs   = 2000
)

// Opcoes de um programa (modo instalar).
type Opcoes struct {
	Escopo     string // "", "user" ou "machine"
	Local      string // --location
	Forcar     bool   // --force
	Interativo bool   // --interactive (sem --silent nem --disable-interactivity)
	Versao     string // --version
}

func (o Opcoes) vazia() bool { return o == Opcoes{} }

var (
	versaoValida   = regexp.MustCompile(`^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$`)
	localSegmento  = regexp.MustCompile(`^[\p{L}\p{N}_()+-]([\p{L}\p{N} _.()+-]*[\p{L}\p{N}_()+-])?$`)
	localReservado = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$`)
	localDisco     = regexp.MustCompile(`^[A-Za-z]:\\`)
)

// localValido: mesmo criterio de normalizarLocal() em src/js/apps.js. O caminho
// tem de vir ja normalizado (sem "\" no fim).
func localValido(l string) bool {
	if len(l) > 200 || len(l) <= 3 || !localDisco.MatchString(l) || strings.HasSuffix(l, `\`) {
		return false
	}
	for _, s := range strings.Split(l[3:], `\`) {
		if s == "." || s == ".." || !localSegmento.MatchString(s) || localReservado.MatchString(s) {
			return false
		}
	}
	return true
}

// lerOpcoes le o bloco do fim do arquivo. Devolve as opcoes por id (minusculo)
// e o tamanho total do bloco (0 = nao ha), para quem le o anexo de ids ignorar
// esse trecho.
func lerOpcoes(r io.ReaderAt, tamanho int64) (map[string]Opcoes, int64, error) {
	rodape := int64(len(magicoOpcoes) + 4)
	if tamanho < rodape {
		return nil, 0, nil
	}
	fim := make([]byte, rodape)
	if _, err := r.ReadAt(fim, tamanho-rodape); err != nil || string(fim[4:]) != magicoOpcoes {
		return nil, 0, nil
	}
	n := int64(binary.LittleEndian.Uint32(fim[:4]))
	if n > maxOpcoesBytes || n > tamanho-rodape {
		return nil, 0, errors.New("as opções dos programas anexadas ao arquivo estão corrompidas. Baixe de novo pelo site")
	}
	corpo := make([]byte, n)
	if _, err := r.ReadAt(corpo, tamanho-rodape-n); err != nil {
		return nil, 0, errors.New("não consegui ler as opções dos programas anexadas ao arquivo. Baixe de novo pelo site")
	}
	opc, err := interpretarOpcoes(string(corpo))
	if err != nil {
		return nil, 0, err
	}
	return opc, n + rodape, nil
}

func interpretarOpcoes(corpo string) (map[string]Opcoes, error) {
	saida := map[string]Opcoes{}
	if strings.TrimSpace(corpo) == "" {
		return saida, nil
	}
	linhas := strings.Split(corpo, "\n")
	if len(linhas) > maxOpcoesIDs {
		return nil, errors.New("opções demais anexadas ao arquivo. Baixe de novo pelo site com menos programas")
	}
	for _, linha := range linhas {
		if len(linha) > maxOpcoesLinha {
			return nil, errors.New("uma das opções anexadas ao arquivo é longa demais. Baixe de novo pelo site")
		}
		c := strings.Split(linha, "\t")
		if len(c) != 5 {
			return nil, fmt.Errorf("opção fora do formato no arquivo: %q. Baixe de novo pelo site", limitar(linha))
		}
		id := c[0]
		if len(id) > maxIDExtra || !idValido.MatchString(id) {
			return nil, fmt.Errorf("id de pacote inválido nas opções do arquivo: %q. Baixe de novo pelo site", limitar(id))
		}
		var o Opcoes
		switch c[1] {
		case "", "user", "machine":
			o.Escopo = c[1]
		default:
			return nil, fmt.Errorf("escopo inválido nas opções de %s. Baixe de novo pelo site", id)
		}
		for _, l := range c[2] {
			switch l {
			case 'f':
				o.Forcar = true
			case 'i':
				o.Interativo = true
			default:
				return nil, fmt.Errorf("opção desconhecida nas opções de %s. Baixe de novo pelo site", id)
			}
		}
		if c[3] != "" {
			if !versaoValida.MatchString(c[3]) {
				return nil, fmt.Errorf("versão inválida nas opções de %s. Baixe de novo pelo site", id)
			}
			o.Versao = c[3]
		}
		if c[4] != "" {
			if !localValido(c[4]) {
				return nil, fmt.Errorf("pasta inválida nas opções de %s. Baixe de novo pelo site", id)
			}
			o.Local = c[4]
		}
		if !o.vazia() {
			saida[strings.ToLower(id)] = o
		}
	}
	return saida, nil
}

func limitar(s string) string {
	if len(s) > 60 {
		return s[:60] + "…"
	}
	return s
}

// aplicarOpcoes poe as opcoes em cada programa da lista (por id, sem diferenciar
// maiusculas). Opcao de id que nao esta na lista e ignorada.
func aplicarOpcoes(apps []App, opc map[string]Opcoes) {
	for i := range apps {
		if o, ok := opc[strings.ToLower(apps[i].ID)]; ok {
			apps[i].Opc = o
		}
	}
}

// argsInstalar monta a linha do "winget install" de um programa. silent e a
// escolha geral (toggle do site); a opcao "interativo" do programa vence: tira
// --silent e --disable-interactivity so dele. extra entra no fim (ex.: o
// "--scope machine" da nova tentativa).
func argsInstalar(app App, silent bool, extra ...string) []string {
	fonte := app.Source
	if fonte == "" {
		fonte = "winget"
	}
	args := []string{"install", "--id", app.ID, "--exact", "--source", fonte,
		"--accept-source-agreements", "--accept-package-agreements"}
	if app.Opc.Interativo {
		args = append(args, "--interactive")
	} else {
		args = append(args, "--disable-interactivity")
		if silent {
			args = append(args, "--silent")
		}
	}
	if app.Locale != "" {
		args = append(args, "--locale", app.Locale)
	}
	if app.Opc.Versao != "" {
		args = append(args, "--version", app.Opc.Versao)
	}
	if app.Opc.Escopo != "" {
		args = append(args, "--scope", app.Opc.Escopo)
	}
	if app.Opc.Local != "" {
		args = append(args, "--location", app.Opc.Local)
	}
	if app.Opc.Forcar {
		args = append(args, "--force")
	}
	return append(args, extra...)
}
