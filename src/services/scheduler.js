const cron = require('node-cron');
const { main: ejecutarSeguimiento } = require('../scraper/seguimiento');

let tareaActiva = null;
let ultimoScrape = null;
let scrapingEnProgreso = false;

/**
 * Inicia el scheduler para scraping periódico de seguimiento
 */
function iniciarScheduler() {
  const intervalo = process.env.SCRAPE_INTERVAL || '*/30 * * * *';

  if (!cron.validate(intervalo)) {
    console.error(`❌ Intervalo cron inválido: ${intervalo}`);
    return;
  }

  tareaActiva = cron.schedule(intervalo, async () => {
    if (scrapingEnProgreso) {
      console.log('⏳ Scraping ya en progreso, saltando...');
      return;
    }

    scrapingEnProgreso = true;
    console.log(`\n⏰ [${new Date().toLocaleString('es-PE')}] Ejecutando seguimiento programado...`);

    try {
      const { resultados, alertas } = await ejecutarSeguimiento();
      ultimoScrape = {
        fecha: new Date().toISOString(),
        documentos: resultados.length,
        alertas: alertas.length,
        exitoso: true
      };

      if (alertas.length > 0) {
        console.log(`🚨 ¡${alertas.length} documentos derivados a ${process.env.USER_NOMBRE || 'tu nombre'}!`);
      }

      console.log(`✅ Seguimiento completado: ${resultados.length} docs, ${alertas.length} alertas`);

    } catch (error) {
      console.error('❌ Error en seguimiento programado:', error.message);
      ultimoScrape = {
        fecha: new Date().toISOString(),
        error: error.message,
        exitoso: false
      };
    } finally {
      scrapingEnProgreso = false;
    }
  });

  console.log(`⏰ Scheduler iniciado: ${intervalo}`);
}

/**
 * Detiene el scheduler
 */
function detenerScheduler() {
  if (tareaActiva) {
    tareaActiva.stop();
    tareaActiva = null;
    console.log('⏰ Scheduler detenido');
  }
}

/**
 * Estado del scheduler
 */
function estadoScheduler() {
  return {
    activo: tareaActiva !== null,
    intervalo: process.env.SCRAPE_INTERVAL || '*/30 * * * *',
    ultimoScrape,
    scrapingEnProgreso
  };
}

module.exports = { iniciarScheduler, detenerScheduler, estadoScheduler };
