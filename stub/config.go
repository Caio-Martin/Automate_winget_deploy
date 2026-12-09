package main

// Lista de apps do instalador .exe, lida do NOME do proprio arquivo.
// Codigo puro (sem dependencia de Windows) para os testes rodarem no
// Linux/CI.
//
// Por que o nome e nao o conteudo: assim o .exe e o MESMO arquivo para todo
// mundo. Isso deixa o antivirus e o SmartScreen acumularem reputacao num unico
// hash e permite assinar o executavel (dado colado no fim de um .exe assinado
// invalida a assinatura).
//
// Formato, espelhado em nomeExe() de src/js/app.js:
//
//	win-auto_<versao><modo><codigos>.exe
//	  versao  "1"
//	  modo    "s" (instalacao silenciosa) ou "i" (interativa)
//	  codigos mapa de bits em base 32 (0-9, a-v): o caractere i guarda os
//	          bits 5i..5i+4; bit k ligado = app com codigo "n" = k
//
// Ex.: win-auto_1s41.exe = silencioso, apps 2 ("4" = bit 2) e 5 ("1" = bit 0
// do segundo caractere, 5*1+0). O navegador pode acrescentar " (1)" ao nome; isso
// e ignorado.

import (
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

const alfabeto = "0123456789abcdefghijklmnopqrstuv"

type App struct {
	ID     string
	Name   string
	Source string
	// Locale: so para apps com instalador por idioma (ex. WinRAR, "pt-BR").
	// O winget usa --locale como filtro, sem cair para outro idioma.
	Locale string
}

type Config struct {
	Silent bool
	Apps   []App
	// Codigos que estao no nome mas nao no catalogo deste instalador (app
	// removido do site). Sao avisados e pulados.
	Ignorados []int
}

var reNome = regexp.MustCompile(`(?i)win-auto_([0-9a-v]{3,220})`)

// Mesmo criterio do CI para Package Identifier: defesa extra, o catalogo vem
// compilado no proprio .exe. Letras Unicode sao validas: os pacotes da Receita
// Federal tem acento no ID (ReceitaFederaldoBrasil.SpedContábil). Espaco,
// aspas e simbolos de shell continuam fora.
var idValido = regexp.MustCompile(`^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$`)
var localeValido = regexp.MustCompile(`^[a-z]{2}(-[A-Z]{2})?$`)

const erroNome = "não achei a lista de apps no nome deste arquivo. " +
	"O nome precisa continuar como o site gerou (win-auto_...exe). Baixe de novo pelo site e não renomeie"

func configDoNome(caminho string, cat map[int]App) (Config, error) {
	var cfg Config
	m := reNome.FindStringSubmatch(filepath.Base(caminho))
	if m == nil {
		return cfg, errors.New(erroNome)
	}
	carga := strings.ToLower(m[1])
	if carga[0] != '1' {
		return cfg, fmt.Errorf("este arquivo foi gerado por uma versão mais nova do site (formato %q). Baixe o instalador de novo", carga[:1])
	}
	switch carga[1] {
	case 's':
		cfg.Silent = true
	case 'i':
	default:
		return cfg, errors.New(erroNome)
	}
	var codigos []int
	for i, ch := range carga[2:] {
		v := strings.IndexRune(alfabeto, ch)
		for b := 0; b < 5; b++ {
			if v>>b&1 == 1 {
				codigos = append(codigos, i*5+b)
			}
		}
	}
	sort.Ints(codigos)
	for _, n := range codigos {
		app, ok := cat[n]
		if !ok {
			cfg.Ignorados = append(cfg.Ignorados, n)
			continue
		}
		if app.Locale != "" && !localeValido.MatchString(app.Locale) {
			return Config{}, fmt.Errorf("idioma inválido no catálogo para %s", app.ID)
		}
		if !idValido.MatchString(app.ID) {
			return cfg, fmt.Errorf("id de pacote inválido no catálogo: %q", app.ID)
		}
		if app.Source != "winget" && app.Source != "msstore" {
			return cfg, fmt.Errorf("fonte inválida em %s: %q", app.ID, app.Source)
		}
		cfg.Apps = append(cfg.Apps, app)
	}
	if len(cfg.Apps) == 0 {
		return cfg, errors.New("a lista de apps está vazia. Escolha os apps no site e baixe de novo")
	}
	return cfg, nil
}
