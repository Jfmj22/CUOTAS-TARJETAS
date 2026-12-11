@echo off
chcp 65001 >nul
title Instalador Office 2021
cd /d "%~dp0"

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Ejecuta este archivo como ADMINISTRADOR ^(clic derecho - Ejecutar como administrador^).
  pause & exit /b
)

if not exist setup.exe (
  echo No encuentro setup.exe en esta carpeta.
  echo Descarga la ODT de Microsoft: https://www.microsoft.com/en-us/download/details.aspx?id=49117
  echo Ejecutala, extraela en esta misma carpeta y vuelve a abrir este archivo.
  pause & exit /b
)

:menu
cls
echo ==============================
echo    INSTALAR OFFICE 2021
echo ==============================
echo  1. Hogar y Empresas 2021
echo  2. Hogar y Estudiantes 2021
echo  3. Professional 2021
echo  4. Professional Plus 2021
echo  5. Solo Word, Excel y PowerPoint ^(Prof. Plus^)
echo  0. Salir
echo.
set "PROD="
set "EXCL="
set /p op=Elige una opcion: 

if "%op%"=="1" set PROD=HomeBusiness2021Retail
if "%op%"=="2" set PROD=HomeStudent2021Retail
if "%op%"=="3" set PROD=Professional2021Retail
if "%op%"=="4" set PROD=ProPlus2021Retail
if "%op%"=="5" (
  set PROD=ProPlus2021Retail
  set EXCL=1
)
if "%op%"=="0" exit /b
if not defined PROD goto menu

echo.
echo  Idioma: 1. Espanol ^(Espana^)  2. Espanol ^(Mexico/LatAm^)  3. English
set /p id=Elige idioma: 
set LANG=es-es
if "%id%"=="2" set LANG=es-mx
if "%id%"=="3" set LANG=en-us

echo.
echo  Arquitectura: 1. 64 bits ^(recomendado^)  2. 32 bits
set /p ar=Elige: 
set ARQ=64
if "%ar%"=="2" set ARQ=32

> config.xml echo ^<Configuration^>
>> config.xml echo   ^<Add OfficeClientEdition="%ARQ%" Channel="Current"^>
>> config.xml echo     ^<Product ID="%PROD%"^>
>> config.xml echo       ^<Language ID="%LANG%" /^>
if defined EXCL (
  >> config.xml echo       ^<ExcludeApp ID="Access" /^>
  >> config.xml echo       ^<ExcludeApp ID="Outlook" /^>
  >> config.xml echo       ^<ExcludeApp ID="Publisher" /^>
  >> config.xml echo       ^<ExcludeApp ID="OneNote" /^>
  >> config.xml echo       ^<ExcludeApp ID="Lync" /^>
  >> config.xml echo       ^<ExcludeApp ID="Groove" /^>
)
>> config.xml echo     ^</Product^>
>> config.xml echo   ^</Add^>
>> config.xml echo   ^<Display Level="Full" AcceptEULA="TRUE" /^>
>> config.xml echo ^</Configuration^>

echo.
echo Instalando %PROD% ^(%LANG%, %ARQ% bits^)... esto puede tardar.
setup.exe /configure config.xml

echo.
echo Listo. Abre Word o Excel para poner tu licencia.
pause
