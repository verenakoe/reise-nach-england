#!/bin/sh
# Hängt an alle Skript- und Stil-Verweise eine neue Versionsnummer, damit Browser nach einem Update nicht die alten Dateien zeigen.
# Vor jedem Push ausführen: sh bump.sh
v=$(date +%s)
sed -i -E "s#(\./[a-z]+\.js)(\?v=[0-9]+)?\"#\1?v=$v\"#" js/*.js
sed -i -E "s#((js|css)/[a-z]+\.(js|css))(\?v=[0-9]+)?\"#\1?v=$v\"#" index.html trainer.html
