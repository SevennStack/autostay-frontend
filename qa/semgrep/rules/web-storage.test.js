// ruleid: autostay.web-storage-write
sessionStorage.setItem('autostay.token', value)
// ruleid: autostay.web-storage-write
localStorage.setItem('k', v)
// ok: autostay.web-storage-write
sessionStorage.getItem('autostay.token')
// ok: autostay.web-storage-write
sessionStorage.removeItem('autostay.token')
