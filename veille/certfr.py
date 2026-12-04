#!/usr/bin/env python3
"""Veille CERT-FR pour l'app Radar d'AhmedOS.

Récupère les flux RSS publics du CERT-FR (alertes, avis, actualités) et les
regroupe dans un seul fichier JSON que le portfolio peut lire.
Lancé automatiquement toutes les 6 heures par GitHub Actions
(.github/workflows/veille-certfr.yml), uniquement avec la bibliothèque standard.

Utilisation : python3 veille/certfr.py sortie.json
"""
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

BASE = "https://www.cert.cyber.gouv.fr"
# type de bulletin -> nombre d'éléments gardés
FLUX = {"alerte": 12, "avis": 40, "actualite": 6}
UA = "Mozilla/5.0 (compatible; portfolio-veille/1.0)"


def lire_flux(nom):
    req = urllib.request.Request(f"{BASE}/{nom}/feed/", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return ET.fromstring(r.read())


def nettoyer_titre(titre):
    maj = bool(re.match(r"\s*\[m[aà]j\]", titre, re.I))
    titre = re.sub(r"^\s*\[m[aà]j\]\s*", "", titre, flags=re.I)
    titre = re.sub(r"\s*\(\d{1,2} \S+ \d{4}\)\s*$", "", titre)  # date en fin de titre
    return titre.strip(), maj


def nettoyer_resume(texte):
    texte = re.sub(r"\s+", " ", (texte or "").replace("*", "")).strip()
    return texte if len(texte) <= 420 else texte[:417].rsplit(" ", 1)[0] + "…"


def main(sortie):
    elements = []
    limite_actus = datetime.now(timezone.utc) - timedelta(days=120)
    for nom, garder in FLUX.items():
        racine = lire_flux(nom)
        lus = []
        for it in racine.findall("./channel/item"):
            lien = (it.findtext("link") or "").strip()
            ident = lien.rstrip("/").rsplit("/", 1)[-1]
            if not ident.startswith("CERTFR-"):
                continue
            date = parsedate_to_datetime(it.findtext("pubDate"))
            if nom == "actualite" and date < limite_actus:
                continue
            titre, maj = nettoyer_titre(it.findtext("title") or "")
            lus.append({
                "id": ident,
                "type": nom,
                "titre": titre,
                "maj": maj,
                "date": date.strftime("%Y-%m-%d"),
                "resume": nettoyer_resume(it.findtext("description")),
                "lien": lien,
            })
        lus.sort(key=lambda e: (e["date"], e["id"]), reverse=True)
        elements += lus[:garder]
    if not any(e["type"] == "avis" for e in elements):
        sys.exit("Flux vide : on garde les anciennes données.")
    ordre = {"alerte": 0, "avis": 1, "actualite": 2}
    elements.sort(key=lambda e: (e["date"], -ordre[e["type"]], e["id"]), reverse=True)
    donnees = {
        "maj": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "CERT-FR (ANSSI) · " + BASE,
        "elements": elements,
    }
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(elements)} bulletins écrits dans {sortie}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "certfr.json")
