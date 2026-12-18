// ruleid: autostay.csv-download-without-formula-guard
const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })

// ok: autostay.csv-download-without-formula-guard
const png = new Blob([bytes], { type: 'image/png' })
