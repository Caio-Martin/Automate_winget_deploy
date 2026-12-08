package main

// Progresso da instalacao: le a saida do winget e transforma em fase e fracao
// (0 a 1) do app atual. Codigo puro, sem Windows, para os testes rodarem no
// Linux/CI. O winget escreve em ingles ou portugues conforme o idioma do
// Windows; as duas formas sao reconhecidas.

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"sync"
)

// Fase do app atual: texto para a janela e fracao ja concluida.
type Fase struct {
	Texto string
	Frac  float64
}

var (
	reTamanho    = regexp.MustCompile(`([\d.,]+)\s*(B|KB|MB|GB)\s*/\s*([\d.,]+)\s*(B|KB|MB|GB)`)
	rePercentual = regexp.MustCompile(`(\d{1,3})\s?%`)
)

const (
	fracBaixando   = 0.05
	fracBaixado    = 0.75
	fracConferido  = 0.78
	fracInstalando = 0.82
)

func bytesDe(num, unidade string) float64 {
	v, err := strconv.ParseFloat(strings.ReplaceAll(num, ",", "."), 64)
	if err != nil {
		return 0
	}
	mult := map[string]float64{"B": 1, "KB": 1 << 10, "MB": 1 << 20, "GB": 1 << 30}[unidade]
	return v * mult
}

func numeroBR(num string) string { return strings.ReplaceAll(num, ".", ",") }

// InterpretarLinha reconhece uma linha da saida do winget. ok=false quando a
// linha nao muda a fase (texto de licenca, linhas vazias etc.).
func InterpretarLinha(linha string) (Fase, bool) {
	l := strings.TrimSpace(linha)
	if l == "" {
		return Fase{}, false
	}
	b := strings.ToLower(l)
	if m := reTamanho.FindStringSubmatch(l); m != nil {
		feito, total := bytesDe(m[1], m[2]), bytesDe(m[3], m[4])
		frac := fracBaixando
		if total > 0 {
			r := feito / total
			if r > 1 {
				r = 1
			}
			frac = fracBaixando + (fracBaixado-fracBaixando)*r
		}
		return Fase{fmt.Sprintf("Baixando: %s %s de %s %s", numeroBR(m[1]), m[2], numeroBR(m[3]), m[4]), frac}, true
	}
	switch {
	case strings.HasPrefix(b, "downloading") || strings.HasPrefix(b, "baixando"):
		return Fase{"Baixando...", fracBaixando}, true
	case strings.Contains(b, "installer hash") || strings.Contains(b, "hash do instalador"):
		return Fase{"Download conferido", fracConferido}, true
	case strings.Contains(b, "starting package install") || strings.Contains(b, "iniciando a instala"):
		return Fase{"Instalando... (alguns programas levam minutos)", fracInstalando}, true
	case strings.Contains(b, "successfully installed") || strings.Contains(b, "instalado com"):
		return Fase{"Instalado", 1}, true
	case strings.Contains(b, "existing package already installed") || strings.Contains(b, "pacote existente"):
		return Fase{"Já instalado; procurando atualização...", fracBaixando}, true
	}
	if m := rePercentual.FindStringSubmatch(l); m != nil && strings.ContainsAny(l, "█▒") {
		p, _ := strconv.Atoi(m[1])
		if p > 100 {
			p = 100
		}
		return Fase{fmt.Sprintf("Progresso: %d%%", p), fracBaixando + (fracBaixado-fracBaixando)*float64(p)/100}, true
	}
	return Fase{}, false
}

// FaseDownload: texto da fase de download quando o tamanho do instalador e
// conhecido (a fracao fica a mesma de "Baixando...").
func FaseDownload(total int64) Fase {
	mb := strings.ReplaceAll(fmt.Sprintf("%.1f MB", float64(total)/(1<<20)), ".", ",")
	return Fase{"Baixando " + mb + "...", fracBaixando}
}

// URLDoDownload extrai o endereco da linha "Downloading <url>" / "Baixando <url>".
func URLDoDownload(linha string) string {
	for _, c := range strings.Fields(linha) {
		if strings.HasPrefix(c, "https://") || strings.HasPrefix(c, "http://") {
			return c
		}
	}
	return ""
}

// PercentualGeral: posicao da barra (0-100) com o app i (base 0) de n na fracao f.
func PercentualGeral(i, n int, f float64) int {
	if n <= 0 {
		return 100
	}
	if f < 0 {
		f = 0
	}
	if f > 1 {
		f = 1
	}
	return int((float64(i) + f) / float64(n) * 100)
}

// Estado compartilhado entre a instalacao (goroutine) e a janela (thread da UI).
type Estado struct {
	mu        sync.Mutex
	instrucao string
	detalhe   string
	pos       int
	versao    int
	fim       bool
	cancelar  bool
}

// Mostrar troca o texto e a barra. A barra nunca anda para tras.
func (e *Estado) Mostrar(instrucao, detalhe string, pos int) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if pos < e.pos && instrucao == e.instrucao {
		pos = e.pos
	}
	e.instrucao, e.detalhe, e.pos = instrucao, detalhe, pos
	e.versao++
}

func (e *Estado) Terminar() {
	e.mu.Lock()
	e.fim = true
	e.versao++
	e.mu.Unlock()
}

func (e *Estado) PedirCancelamento() {
	e.mu.Lock()
	e.cancelar = true
	e.mu.Unlock()
}

func (e *Estado) Cancelado() bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.cancelar
}

// Ler devolve uma copia consistente do estado.
func (e *Estado) Ler() (instrucao, detalhe string, pos, versao int, fim bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.instrucao, e.detalhe, e.pos, e.versao, e.fim
}

// DividirLinhas separa a saida do winget em linhas: a barra de progresso dele
// reescreve a mesma linha com \r, entao \r tambem termina uma linha.
func DividirLinhas(dados []byte, fimDoArquivo bool) (avanco int, linha []byte, err error) {
	for i, c := range dados {
		if c == '\n' || c == '\r' {
			return i + 1, dados[:i], nil
		}
	}
	if fimDoArquivo && len(dados) > 0 {
		return len(dados), dados, nil
	}
	return 0, nil, nil
}

// Plural: "1 programa ficou" / "2 programas ficaram".
func Plural(n int, um, varios string) string {
	if n == 1 {
		return "1 " + um
	}
	return fmt.Sprintf("%d %s", n, varios)
}
