package main

// Lista de apps do instalador .exe, lida do NOME do proprio arquivo.
// Codigo puro (sem dependencia de Windows) para os testes rodarem no
// Linux/CI.
//
// Por que o nome e nao o conteudo: assim o .exe e o MESMO arquivo para todo
// mundo. Isso deixa o antivirus e o SmartScreen acumularem reputacao num unico
// hash e permite assinar o executavel (dado colado no fim de um .exe assinado
// invalida a assinatura). Excecao: quando a lista de programas do catalogo
// completo nao cabe no nome (caminho de 260 do Windows), o site cola os ids no
// fim do arquivo (anexo.go). O caso comum continua sendo o binario intacto.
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
//
// Programas do catalogo completo do winget (fora da lista testada) nao tem
// codigo "n". Eles vao depois dos codigos, um por bloco iniciado em "_", com o
// Package Identifier em base 32 (a-z, 2-7, sem preenchimento):
//
//	win-auto_1s41_<id1>_<id2>.exe
//
// Sem nenhum app testado, os codigos viram "0" (nenhum bit ligado):
// win-auto_1s0_<id1>.exe. O mesmo .exe serve para todos: so o nome muda.

import (
	"encoding/base32"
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
	// Opc: opcoes do programa (anexo WGTKOPT1, ver opcoes.go). Vazio = sem opcoes.
	Opc Opcoes
}

type Config struct {
	Silent bool
	Apps   []App
	// Codigos que estao no nome mas nao no catalogo deste instalador (app
	// removido do site). Sao avisados e pulados.
	Ignorados []int
}

var reNome = regexp.MustCompile(`(?i)win-auto_([0-9a-v]{3,220})((?:_[a-z2-7]{2,200})*)`)

// Limite dos programas do catalogo completo: nao ha numero fixo. O que limita e o
// nome do arquivo, que tem de caber no caminho do Windows (260) com a pasta
// Downloads (o site cuida disso). Cada id tem formato conhecido.
const (
	maxIDExtra = 100
)

var b32 = base32.StdEncoding.WithPadding(base32.NoPadding)

// Mesmo criterio do CI para Package Identifier: defesa extra, o catalogo vem
// compilado no proprio .exe. Letras Unicode sao validas: os pacotes da Receita
// Federal tem acento no ID (ReceitaFederaldoBrasil.SpedContábil). Espaco,
// aspas e simbolos de shell continuam fora.
var idValido = regexp.MustCompile(`^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$`)

// Programas do catalogo completo (nome do arquivo ou anexo: dado de fora) so com
// [A-Za-z0-9._+-]: letra de outro alfabeto (homoglifo, ex. "ο" grego num
// "Gοogle.Chrome") e qualquer simbolo ficam fora. Mesmo criterio de idGeravel()
// em src/js/app.js. Os IDs com acento da Receita vem do catalogo compilado.
var idExtraValido = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._+-]*$`)
var localeValido = regexp.MustCompile(`^[a-z]{2}(-[A-Z]{2})?$`)

const erroNome = "não achei a lista de apps no nome deste arquivo. " +
	"O nome precisa continuar como o site gerou (win-auto_...exe). Baixe de novo pelo site e não renomeie"

func configDoNome(caminho string, cat map[int]App) (Config, error) {
	return configDe(caminho, cat, nil)
}

// configDe le o nome do arquivo e junta os programas do anexo (ids que nao
// couberam no nome; veja anexo.go).
func configDe(caminho string, cat map[int]App, doAnexo []string) (Config, error) {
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
	extras, err := extrasDoNome(m[2], cfg.Apps)
	if err != nil {
		return Config{}, err
	}
	cfg.Apps = append(cfg.Apps, extras...)
	maisExtras, err := validarExtras(doAnexo, cfg.Apps)
	if err != nil {
		return Config{}, err
	}
	cfg.Apps = append(cfg.Apps, maisExtras...)
	if len(cfg.Apps) == 0 {
		return cfg, errors.New("a lista de apps está vazia. Escolha os apps no site e baixe de novo")
	}
	return cfg, nil
}

// extrasDoNome le os blocos "_<id em base 32>" do nome. Cada id passa pelo mesmo
// filtro de formato do catalogo compilado (idValido): o nome do arquivo e dado
// de fora e nunca vira argumento sem ser conferido. Repetidos e ids que ja estao
// na lista testada sao ignorados.
func extrasDoNome(blocos string, ja []App) ([]App, error) {
	var ids []string
	for _, b := range strings.Split(blocos, "_") {
		if b == "" {
			continue
		}
		bruto, err := b32.DecodeString(strings.ToUpper(b))
		if err != nil {
			return nil, errors.New("um programa do catálogo completo no nome do arquivo está ilegível. Baixe de novo pelo site e não renomeie")
		}
		ids = append(ids, string(bruto))
	}
	return validarExtras(ids, ja)
}

// validarExtras confere o formato de cada id (venha do nome ou do anexo: os dois
// sao dado de fora e nunca viram argumento sem ser conferidos) e descarta
// repetidos e ids que ja estao na lista.
func validarExtras(ids []string, ja []App) ([]App, error) {
	var extras []App
	visto := map[string]bool{}
	for _, a := range ja {
		visto[strings.ToLower(a.ID)] = true
	}
	for _, id := range ids {
		if len(id) > maxIDExtra || !idExtraValido.MatchString(id) {
			return nil, fmt.Errorf("id de pacote inválido no arquivo: %q. Baixe de novo pelo site", id)
		}
		if visto[strings.ToLower(id)] {
			continue
		}
		visto[strings.ToLower(id)] = true
		// Sem nome amigavel: a janela mostra o proprio id.
		extras = append(extras, App{ID: id, Name: id, Source: "winget"})
	}
	return extras, nil
}
