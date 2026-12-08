# SPLIT OR DIE
App para dividir gastos de forma sencilla. 

https://splitordie.ar

## Exportar cuentas

En el resultado de una cuenta, elegí **Exportar PDF**. En **Cuentas guardadas** podés descargar el PDF de una cuenta o marcar varias, elegir **Calcular seleccionadas** y exportar ese resultado. El total conserva el reparto de cada cuenta y compensa saldos de participantes con el mismo nombre. El PDF se genera en el navegador, sin enviar los datos de las cuentas.

Pruebas sin dependencias de instalación: `node tests/reportes.test.cjs`.

La distribución web local de jsPDF 4.2.1 se obtuvo de npm. Su licencia MIT se incluye en `scripts/vendor/jspdf-LICENSE.txt`.

Los reportes PDF usan un subconjunto latino de Noto Sans renombrado Split Report Sans. Se incluye su licencia SIL OFL 1.1 en `scripts/vendor/split-report-fonts-OFL.txt`. El resumen combinado va primero y cada cuenta comienza en una página identificada.
