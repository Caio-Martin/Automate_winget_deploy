#!/usr/bin/env python3
"""Testes do filtro na origem do indice (scripts/indice-winget.py).

Roda com: python3 -m unittest discover -s tests/python  (tambem chamado pelo npm test).
So biblioteca padrao.
"""
import importlib.util
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import zipfile

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SCRIPT = os.path.join(RAIZ, "scripts", "indice-winget.py")

spec = importlib.util.spec_from_file_location("indice_winget", SCRIPT)
assert spec and spec.loader
iw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(iw)

IDS_RUINS = [
    "G\u03bfogle.Chrome",          # o grego (homoglifo)
    "Goog\u043ce.Chrome",          # l cirilico
    "ReceitaFederaldoBrasil.SpedCont\u00e1bil",  # acento: fica so na lista testada
    "AT&T.Tool", "Foo,Bar", "Oi!.App", "Zz.Ab\u201dCd", "Zz.Ab\u2019Cd",
    "Zz.A\u200bB", "Zz.A\u00a0B", "Zz.$(calc)", "Zz.'x'", "Zz.`x", "Zz.A B", "Zz|A", "Zz^A", "Zz%A",
    "-Zz.App", ".Zz.App", "_Zz.App", "", "A" * 101, None,
]
IDS_BONS = ["7zip.7zip", "Google.Chrome", "Zz.A_b+c-d.e", "A" * 100, "9NKSQGP7F2NH"]


class VersaoMaisNova(unittest.TestCase):
    """A versao mais nova de cada pacote vai numa lista paralela (sugestao do campo Versao)."""

    def test_versoes_na_mesma_ordem_e_so_o_formato_aceito(self):
        linhas = [("7zip.7zip", "7-Zip", "7zip", "26.07"), ("Zz.App", "Zz", "", "1.2.3-beta+4"),
                  ("Zz.Ruim", "Ruim", "", "1 2; calc"), ("Zz.Sem", "Sem", "", ""), ("Zz.Tres", "Tres", "")]
        versoes = []
        pacotes, _ = iw.filtrar(linhas, {}, versoes)
        self.assertEqual([p[0] for p in pacotes], ["7zip.7zip", "Zz.App", "Zz.Ruim", "Zz.Sem", "Zz.Tres"])
        self.assertEqual(versoes, ["26.07", "1.2.3-beta+4", "", "", ""])

    def test_id_recusado_nao_gera_versao(self):
        versoes = []
        pacotes, _ = iw.filtrar([("Zz Ruim", "N", "", "1.0"), ("Zz.Bom", "N", "", "2.0")], {}, versoes)
        self.assertEqual(len(pacotes), len(versoes))
        self.assertEqual(versoes, ["2.0"])

    def test_chamada_antiga_sem_versoes_segue_igual(self):
        pacotes, _ = iw.filtrar([("Zz.Bom", "N", "")], {})
        self.assertEqual(pacotes, [["Zz.Bom", "N"]])


class FiltroDeId(unittest.TestCase):
    def test_ids_ruins_ficam_de_fora(self):
        for i in IDS_RUINS:
            pacotes, conta = iw.filtrar([(i, "Nome", "")], {})
            self.assertEqual(pacotes, [], repr(i))
            self.assertEqual(conta["id"], 1, repr(i))

    def test_ids_bons_entram(self):
        for i in IDS_BONS:
            pacotes, conta = iw.filtrar([(i, "Nome", "")], {})
            self.assertEqual(pacotes, [[i, "Nome"]], repr(i))
            self.assertEqual(conta["id"], 0)


class FiltroDeTexto(unittest.TestCase):
    PERIGOSOS = ["\u0000", "\t", "\r", "\n", "\u001b", "\u007f", "\u0085", "\u009f", "\u2028", "\u2029",
                 "\u200b", "\u200f", "\u202a", "\u202e", "\u2060", "\u2066", "\u206f", "\ufeff"] + \
                [chr(c) for c in range(0x2018, 0x2020)]

    def test_tira_controle_aspas_tipograficas_e_invisiveis(self):
        for ch in self.PERIGOSOS:
            pacotes, conta = iw.filtrar([("Zz.App", f"a{ch}b", f"m{ch}n")], {})
            self.assertEqual(pacotes, [["Zz.App", "ab", "mn"]], hex(ord(ch)))
            self.assertEqual((conta["nome"], conta["apelido"]), (1, 1))

    def test_nome_real_com_aspa_tipografica(self):
        pacotes, _ = iw.filtrar([("CapnProto.CapnProto", "Cap\u2019n Proto", "")], {})
        self.assertEqual(pacotes[0][1], "Capn Proto")

    def test_injecao_com_aspa_dupla_tipografica_perde_a_aspa(self):
        nome = "Zz\u201d + (New-Item -ItemType File PWN_x) + \u201c"
        pacotes, _ = iw.filtrar([("Zz.Hostil", nome, "")], {})
        self.assertNotRegex(pacotes[0][1], "[\u201c\u201d]")

    def test_ascii_e_acento_no_nome_ficam(self):
        nome = "AT&T Tool (x64) 1.0 + Cont\u00e1bil - Programmer's Notepad <=>"
        pacotes, conta = iw.filtrar([("Zz.App", nome, "")], {})
        self.assertEqual(pacotes[0][1], nome)
        self.assertEqual(conta["nome"], 0)

    def test_nome_que_fica_vazio_vira_o_id(self):
        pacotes, _ = iw.filtrar([("Zz.App", "\u202e\u200b", "")], {})
        self.assertEqual(pacotes[0][1], "Zz.App")

    def test_fabricante_dos_principais_tambem_e_limpo(self):
        pacotes, conta = iw.filtrar([("Zz.App", "Nome", "zz")], {"Zz.App": (3, "Fab\u202e\u2019rica", True)})
        self.assertEqual(pacotes, [["Zz.App", "Nome", "zz", "Fabrica", 3, 1]])
        self.assertEqual(conta["fabricante"], 1)


class FabricanteComEscape(unittest.TestCase):
    """Bug 2 do QA: o indice traz pub como "u817Eu8BAF..." (escape sem a barra)."""

    CASOS = {
        "u7F51u6613u516Cu53F8": "\u7f51\u6613\u516c\u53f8",
        "u817Eu8BAFu79D1u6280(u6DF1u5733)u6709u9650u516Cu53F8": "\u817e\u8baf\u79d1\u6280(\u6df1\u5733)\u6709\u9650\u516c\u53f8",
        "Rafau0142 Mikrut": "Rafa\u0142 Mikrut",
        "VxE1clav Jedliu010Dka": "V\u00e1clav Jedli\u010dka",
        "Capu2019n Proto": "Cap'n Proto",
        "u042Fu043Du0434u0435u043Au0441 u041Cu0443u0437u044Bu043Au043": "\u042f\u043d\u0434\u0435\u043a\u0441 \u041c\u0443\u0437\u044b\u043a",
        "uD83DuDE00": "",
        "u0041u0042": "",
    }
    INTACTOS = ["DucFabulous", "Bluebeam, Inc.", "Youda008", "Mozilla", "Igor Pavlov", "Fab\u2019rica"]

    def test_decodifica_ou_zera(self):
        for cru, esperado in self.CASOS.items():
            self.assertEqual(iw.limpar_fabricante(cru), esperado, cru)

    def test_nao_mexe_em_nome_normal(self):
        for pub in self.INTACTOS:
            self.assertEqual(iw.decodificar_escapes(pub), pub)

    def test_nada_sai_com_escape_cru(self):
        for cru in self.CASOS:
            pacotes, _ = iw.filtrar([("Zz.App", "Nome", "")], {"Zz.App": (1, cru, True)})
            self.assertNotRegex(pacotes[0][3], r"u[0-9A-Fa-f]{4}")

    def test_principais_reais_sem_escape(self):
        lista = json.load(open(os.path.join(RAIZ, "scripts", "dados", "winget-principais.json"), encoding="utf-8"))["pacotes"]
        sobra = [p["id"] for p in lista if iw.SO_ESCAPE.match(iw.limpar_fabricante(p.get("pub", "")))
                 or __import__("re").search(r"(u[0-9A-F]{4}){2,}", iw.limpar_fabricante(p.get("pub", "")))]
        self.assertEqual(sobra, [])


class ScriptInteiro(unittest.TestCase):
    """Roda o script com um source2.msix falso, como o deploy."""

    def test_gera_json_sem_os_hostis(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = os.path.join(tmp, "index.db")
            con = sqlite3.connect(db)
            con.execute("create table packages (id text, name text, moniker text, latest_version text)")
            linhas = [("7zip.7zip", "7-Zip", "7zip"), ("G\u03bfogle.Chrome", "Google Chrome", "chrome"),
                      ("Zz.Hostil", "Zz\u201d$(calc)\u201c\u2028x", None), ("AT&T.Tool", "AT&T", None),
                      ("ReceitaFederaldoBrasil.SpedCont\u00e1bil", "Sped Cont\u00e1bil", None)]
            con.executemany("insert into packages values (?, ?, ?, '1.0')", linhas)
            con.commit()
            con.close()
            msix = os.path.join(tmp, "source2.msix")
            with zipfile.ZipFile(msix, "w") as z:
                z.write(db, "Public/index.db")
            saida = os.path.join(tmp, "out", "indice.json")
            r = subprocess.run([sys.executable, SCRIPT, saida, msix], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("fora por ID: 3", r.stdout)
            with open(saida, encoding="utf-8") as f:
                dados = json.load(f)
            ids = [p[0] for p in dados["pacotes"]]
            self.assertEqual(sorted(ids), ["7zip.7zip", "Zz.Hostil"])
            self.assertEqual(dados["total"], 2)
            hostil = next(p for p in dados["pacotes"] if p[0] == "Zz.Hostil")
            self.assertEqual(hostil[1], "Zz$(calc)x")  # $ fica (o site tira na carga); aspas e U+2028 saem
            for p in dados["pacotes"]:
                for campo in p:
                    if isinstance(campo, str):
                        self.assertIsNone(iw.TEXTO_PERIGOSO.search(campo), repr(campo))


if __name__ == "__main__":
    unittest.main()
