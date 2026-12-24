@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

if "%KVANT_RAM%"=="" set "KVANT_RAM=4G"

where java >nul 2>nul
if errorlevel 1 (
    echo [KvantCore] ERROR: Java not found. Install JDK 21 ^(for 1.21.x^) or JDK 25 ^(for 26.x^).
    pause
    exit /b 1
)

set "JAVA_MAJOR=21"
for /f "tokens=3" %%g in ('java -version 2^>^&1 ^| findstr /i "version"') do (
    set "RAW_VER=%%~g"
)
for /f "tokens=1,2 delims=." %%a in ("%RAW_VER%") do (
    if "%%a"=="1" (
        set "JAVA_MAJOR=%%b"
    ) else (
        set "JAVA_MAJOR=%%a"
    )
)

set "SERVER_JAR="
for %%f in (folia-*.jar paper-*.jar *.jar) do (
    if not defined SERVER_JAR (
        echo %%f | findstr /i /b "kvant-agent-" >nul
        if errorlevel 1 (
            echo %%f | findstr /i "kvantcore.jar" >nul
            if errorlevel 1 set "SERVER_JAR=%%f"
        )
    )
)

if not defined SERVER_JAR (
    echo [KvantCore] ERROR: Server JAR not found in %cd%
    pause
    exit /b 1
)

if not exist eula.txt echo eula=true>eula.txt

set "ZGEN="
if %JAVA_MAJOR% LEQ 22 if %JAVA_MAJOR% GEQ 21 set "ZGEN=-XX:+ZGenerational"

set "AGENT="
if exist kvant-agent-1.0.0.jar set "AGENT=-javaagent:kvant-agent-1.0.0.jar"

echo [KvantCore] Starting %SERVER_JAR% (Java %JAVA_MAJOR%, RAM %KVANT_RAM%)...
java -Xms%KVANT_RAM% -Xmx%KVANT_RAM% -XX:+UseZGC %ZGEN% -XX:+AlwaysPreTouch -XX:+DisableExplicitGC -XX:+PerfDisableSharedMem -Dfile.encoding=UTF-8 %AGENT% -jar "%SERVER_JAR%" --nogui
echo.
echo [KvantCore] Server stopped.
pause
