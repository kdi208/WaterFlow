@echo off
REM Windows build. Requires tweego.exe on PATH and SugarCube 2.37.3 in a storyformats folder
REM (download both from https://www.motoslave.net/tweego/ and https://www.motoslave.net/sugarcube/2/).
if not exist dist mkdir dist
tweego -o dist\index.html src
echo Built dist\index.html
