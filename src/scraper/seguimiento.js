/**
 * ATDC SEDAPAL - Seguimiento de Documentos Derivados
 *
 * Navega las primeras 5 páginas de documentos derivados,
 * lee el tab "Seguimiento Documentos" de cada uno, y genera
 * alertas cuando aparece SERGIO ZEGARRA CORNE en la columna "Derivado".
 *
 * Flujo:
 * 1. Login → Dashboard → Click tarjeta "Derivado"
 * 2. Para cada página (1-5):
 *    a. Extraer documentos de la tabla
 *    b. Para cada doc: click fila → tab Seguimiento → leer tabla
 *    c. Navegar a la siguiente página
 * 3. Generar TXT + JSON con alertas
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const { chromium } = require('playwright');
const fs = require('fs');

const ATDC_URL = process.env.ATDC_URL || 'http://atdc.sedapal.com.pe/atdc/';
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const NOMBRE_ALERTA = process.env.USER_NOMBRE || 'SERGIO ZEGARRA CORNE';
const MAX_PAGINAS = process.env.MAX_PAGINAS || 5;

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  const screenshotDir = path.join(DATA_DIR, 'screenshots');
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });

  const resultados = [];
  const alertas = [];

  try {
    // ===== 1. LOGIN =====
    console.log('🔐 Login...');
    await page.goto(ATDC_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('input[id*="j_id30"]', { timeout: 10000 });
    await page.locator('input[id*="j_id30"]').fill(process.env.ATDC_USER);
    await page.locator('input[id*="j_id32"]').fill(process.env.ATDC_PASS);
    await page.locator('input[id*="j_id34"]').click();
    await page.waitForTimeout(5000);
    console.log('✅ Login OK');

    // ===== 2. CLICK EN TARJETA "DERIVADO" =====
    console.log('📄 Click en tarjeta "Derivado" del dashboard...');
    await page.locator('.card-item:has-text("Derivado")').first().click();

    try {
      await page.waitForSelector('table th', { timeout: 15000 });
      console.log('✅ Tabla cargada');
    } catch {
      await page.waitForTimeout(5000);
    }

    // Cerrar modal
    await page.waitForTimeout(2000);
    await page.evaluate(() => {
      document.querySelectorAll('input[type="submit"]').forEach(btn => {
        if (btn.value === 'Salir') btn.click();
      });
      document.querySelectorAll('[class*="iceModlPnl"], [class*="iceModlPnlMsk"]').forEach(el => {
        el.style.display = 'none';
      });
    });
    await page.waitForTimeout(2000);

    // Leer info de paginación
    const infoPag = await page.evaluate(() => {
      const texto = document.body.innerText;
      const match = texto.match(/(\d+)\s*registros?\s*encontrados.*?Pagina\s*\d+\s*\/\s*(\d+)/i);
      if (match) return { total: match[1], paginas: match[2] };
      return null;
    });
    if (infoPag) {
      console.log(`� ${infoPag.total} registros en ${infoPag.paginas} páginas`);
    }

    // ===== 3. PROCESAR MÚLTIPLES PÁGINAS =====
    console.log(`\n📄 Procesando las primeras ${MAX_PAGINAS} páginas...\n`);

    for (let pag = 1; pag <= MAX_PAGINAS; pag++) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`📄 PÁGINA ${pag} / ${MAX_PAGINAS}`);
      console.log(`${'='.repeat(60)}`);

      // Si no es la primera página, navegar
      if (pag > 1) {
        const navegado = await navegarPagina(page, pag);
        if (!navegado) {
          console.log(`⚠️ No se pudo navegar a la página ${pag}, finalizando.`);
          break;
        }
        await page.waitForTimeout(4000);
      }

      // Extraer documentos de esta página
      const documentos = await extraerDocumentosPagina(page);
      console.log(`📋 ${documentos.length} documentos en página ${pag}`);

      if (documentos.length === 0) {
        console.log('⚠️ Sin documentos, fin.');
        break;
      }

      // Para cada documento: click → tab Seguimiento → leer
      for (let i = 0; i < documentos.length; i++) {
        const doc = documentos[i];
        const numGlobal = resultados.length + 1;
        console.log(`\n--- [P${pag}-${i + 1}/${documentos.length}] (#${numGlobal}) Reg: ${doc.registro} | ${doc.remitente?.substring(0, 35)}`);

        try {
          await procesarDocumento(page, doc, alertas);
          resultados.push(doc);
        } catch (error) {
          console.log(`  ❌ Error: ${error.message}`);
          doc.seguimiento = [];
          resultados.push(doc);
        }
      }
    }

    // ===== 4. GENERAR TXT + JSON =====
    generarTxt(resultados, alertas);

    // Resumen de alertas
    if (alertas.length > 0) {
      console.log(`\n🚨🚨🚨 ${alertas.length} DOCUMENTOS DERIVADOS A ${NOMBRE_ALERTA} 🚨🚨🚨`);
      for (const a of alertas) {
        console.log(`  → Reg.${a.registro} | ${a.asunto?.substring(0, 50)}`);
      }
    } else {
      console.log(`\n✅ Ningún documento derivado a ${NOMBRE_ALERTA} en esta consulta`);
    }

    console.log(`\n📊 Total: ${resultados.length} documentos procesados, ${alertas.length} alertas`);
    console.log('✅ Proceso completado');

  } catch (error) {
    console.error('❌ Error:', error.message);
    await page.screenshot({ path: path.join(screenshotDir, 'seg_error.png'), fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
  }

  return { resultados, alertas };
}

/**
 * Navega a una página específica usando los botones de paginación ICEfaces
 * Los botones tienen formato: |< << < [1] [2] [3] [4] [5] > >> >|
 */
async function navegarPagina(page, numeroPagina) {
  console.log(`  🔄 Navegando a página ${numeroPagina}...`);

  const clicked = await page.evaluate((num) => {
    // Buscar en los dataScroll de ICEfaces
    const scrollers = document.querySelectorAll('[id*="dataScroll"]');
    for (const scroller of scrollers) {
      // Buscar el link con el número exacto de página
      const links = scroller.querySelectorAll('a');
      for (const link of links) {
        if (link.textContent.trim() === String(num)) {
          link.click();
          return `OK: página ${num}`;
        }
      }
    }

    // Fallback: buscar cualquier link con el número
    const allLinks = document.querySelectorAll('a');
    for (const link of allLinks) {
      const text = link.textContent.trim();
      const parent = link.closest('[id*="dataScroll"], [class*="iceDatPgr"]');
      if (parent && text === String(num)) {
        link.click();
        return `Fallback: ${link.id}`;
      }
    }

    return null;
  }, numeroPagina);

  if (clicked) {
    console.log(`  ✅ ${clicked}`);
    return true;
  }

  // Si no encontró el número, intentar con ">" (siguiente)
  console.log('  ⚠️ Botón de página no encontrado, probando ">"...');
  const nextClicked = await page.evaluate(() => {
    const scrollers = document.querySelectorAll('[id*="dataScroll"]');
    for (const scroller of scrollers) {
      const links = scroller.querySelectorAll('a');
      for (const link of links) {
        if (link.textContent.trim() === '>') {
          link.click();
          return true;
        }
      }
    }
    return false;
  });

  if (nextClicked) {
    console.log('  ✅ Navegado con ">"');
    return true;
  }

  return false;
}

/**
 * Procesa un documento: click → tab Seguimiento → leer tabla → volver
 */
async function procesarDocumento(page, doc, alertas) {
  // Click en la fila
  const filaClicked = await page.evaluate((reg) => {
    const tds = document.querySelectorAll('table tbody tr td:first-child');
    for (const td of tds) {
      if (td.textContent.trim() === reg) {
        td.parentElement.click();
        return true;
      }
    }
    return false;
  }, doc.registro);

  if (!filaClicked) {
    console.log('  ⚠️ No se pudo seleccionar la fila');
    doc.seguimiento = [];
    return;
  }

  await page.waitForTimeout(2000);

  // Click en tab "Seguimiento Documentos"
  const tabClicked = await page.evaluate(() => {
    const links = document.querySelectorAll('a.icePnlTbLblLnk, a[class*="icePnlTbLbl"]');
    for (const link of links) {
      if (link.textContent?.trim() === 'Seguimiento Documentos') {
        link.click();
        return true;
      }
    }
    return false;
  });

  if (!tabClicked) {
    console.log('  ⚠️ Tab no encontrado');
    doc.seguimiento = [];
    return;
  }

  await page.waitForTimeout(5000);

  // Leer tabla de seguimiento (ID: idProductos3)
  const seguimiento = await page.evaluate(() => {
    const datos = [];
    let tabla = document.querySelector('table[id*="idProductos3"]');

    if (!tabla) {
      const tablas = document.querySelectorAll('table.iceDatTbl, table');
      for (const t of tablas) {
        const headers = Array.from(t.querySelectorAll('th')).map(th => th.textContent.trim());
        if (headers.includes('Seg') && headers.includes('Derivado')) {
          tabla = t;
          break;
        }
      }
    }

    if (!tabla) return datos;

    const filas = tabla.querySelectorAll('tbody tr');
    for (const fila of filas) {
      const celdas = Array.from(fila.querySelectorAll('td')).map(td => td.textContent.trim());
      if (celdas.length < 5 || celdas.every(c => c === '')) continue;

      datos.push({
        'Reg': celdas[0] || '',
        'Seg': celdas[1] || '',
        'Tipo Doc': celdas[2] || '',
        'Numero Doc.': celdas[3] || '',
        'Fecha Derivado': celdas[4] || '',
        'Remite': celdas[5] || '',
        'Remitente': celdas[6] || '',
        'Deriva': celdas[7] || '',
        'Derivado': celdas[8] || '',
        'Comentario': celdas[9] || ''
      });
    }

    return datos;
  });

  console.log(`  📋 ${seguimiento.length} entradas de seguimiento`);
  doc.seguimiento = seguimiento;

  // Verificar alertas
  for (const seg of seguimiento) {
    const derivadoA = seg['Derivado'] || '';
    console.log(`     Seg.${seg['Seg'] || '?'}: ${seg['Remite']?.substring(0, 25) || '-'} → ${derivadoA?.substring(0, 30) || '-'}`);

    if (derivadoA.toUpperCase().includes(NOMBRE_ALERTA.toUpperCase())) {
      console.log(`  🚨 ¡¡ALERTA!! Derivado a ${NOMBRE_ALERTA}`);
      alertas.push({
        registro: doc.registro,
        numDoc: doc.numDoc,
        numExp: doc.numExp,
        remitente: doc.remitente,
        asunto: doc.asunto,
        tipoDoc: doc.tipoDoc,
        fechaDerivacion: seg['Fecha Derivado'],
        remiteArea: seg['Remite'],
        remitePersona: seg['Remitente'],
        derivaArea: seg['Deriva'],
        derivadoPersona: derivadoA,
        comentario: seg['Comentario'] || ''
      });
    }
  }

  // Volver al tab "Documentos Entrantes"
  await page.evaluate(() => {
    const links = document.querySelectorAll('a.icePnlTbLblLnk, a[class*="icePnlTbLbl"]');
    for (const link of links) {
      if (link.textContent?.trim() === 'Documentos Entrantes') {
        link.click();
        return;
      }
    }
  });
  await page.waitForTimeout(3000);
}

/**
 * Extrae documentos de la tabla principal visible
 */
async function extraerDocumentosPagina(page) {
  return await page.evaluate(() => {
    const docs = [];
    const tablas = document.querySelectorAll('table');

    for (const tabla of tablas) {
      const ths = Array.from(tabla.querySelectorAll('th'));
      if (!ths.some(th => th.textContent.trim() === 'Reg')) continue;

      const filas = tabla.querySelectorAll('tbody tr');
      for (const fila of filas) {
        const celdas = Array.from(fila.querySelectorAll('td')).map(td => td.textContent.trim());
        if (celdas.length < 10) continue;
        if (!celdas[0] || !/^\d+$/.test(celdas[0])) continue;

        docs.push({
          registro: celdas[0],
          numDoc: celdas[1],
          numExp: celdas[2],
          remitente: celdas[3],
          asunto: celdas[4],
          tipoDoc: celdas[5],
          tipoIngreso: celdas[6],
          fechaIngreso: celdas[9],
          horaIngreso: celdas[10],
          fechaDerivacion: celdas[11],
          horaDerivacion: celdas[12],
          usuario: celdas[15],
          estado: celdas[16]
        });
      }

      if (docs.length > 0) break;
    }
    return docs;
  });
}

/**
 * Genera TXT + JSON con alertas
 */
function generarTxt(resultados, alertas) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  const ahora = new Date();
  const fecha = ahora.toLocaleDateString('es-PE');
  const hora = ahora.toLocaleTimeString('es-PE');

  const lineas = [
    `=========================================================`,
    `SEGUIMIENTO DE DOCUMENTOS - ATDC SEDAPAL`,
    `Consulta: ${fecha} ${hora}`,
    `Documentos procesados: ${resultados.length}`,
    `=========================================================`,
  ];

  // Sección de alertas
  if (alertas.length > 0) {
    lineas.push('');
    lineas.push(`🚨🚨🚨 ALERTA: ${alertas.length} DOCUMENTO(S) DERIVADOS A ${NOMBRE_ALERTA} 🚨🚨🚨`);
    lineas.push('');
    for (const a of alertas) {
      lineas.push(`  ⚡ Reg.${a.registro} | ${a.numDoc || 'S/N'} | Exp.${a.numExp || '-'}`);
      lineas.push(`     Remitente: ${a.remitente}`);
      lineas.push(`     Asunto: ${a.asunto}`);
      lineas.push(`     De: ${a.remiteArea || '-'} (${a.remitePersona || '-'})`);
      lineas.push(`     Para: ${a.derivaArea || '-'} → ${a.derivadoPersona}`);
      lineas.push(`     Fecha: ${a.fechaDerivacion || '-'}`);
      if (a.comentario) lineas.push(`     Comentario: ${a.comentario}`);
      lineas.push('');
    }
    lineas.push(`=========================================================`);
  } else {
    lineas.push('');
    lineas.push(`✅ Ningún documento derivado a ${NOMBRE_ALERTA} en esta consulta`);
    lineas.push('');
  }

  // Detalle por documento
  lineas.push('');
  lineas.push('DETALLE DE SEGUIMIENTO POR DOCUMENTO:');
  lineas.push('---------------------------------------------------------');

  for (const doc of resultados) {
    lineas.push('');
    lineas.push(`📄 Reg.${doc.registro} | ${doc.numDoc || 'S/N'} | Tipo: ${doc.tipoDoc}`);
    lineas.push(`   Remitente: ${doc.remitente}`);
    lineas.push(`   Asunto: ${doc.asunto}`);

    if (doc.seguimiento && doc.seguimiento.length > 0) {
      lineas.push(`   Cadena de derivación:`);
      for (const seg of doc.seguimiento) {
        const seq = seg['Seg'] || '?';
        const remite = seg['Remite'] || '-';
        const remitente = seg['Remitente'] || '-';
        const deriva = seg['Deriva'] || '-';
        const derivado = seg['Derivado'] || '-';
        const fechaDeriv = seg['Fecha Derivado'] || '-';
        const esAlerta = derivado.toUpperCase().includes(NOMBRE_ALERTA.toUpperCase());

        lineas.push(
          `   ${esAlerta ? '🚨' : '  '} [${seq}] ${fechaDeriv} | De: ${remite} (${remitente}) → Para: ${deriva} (${derivado})`
        );
      }
    } else {
      lineas.push(`   Sin datos de seguimiento`);
    }
    lineas.push('---------------------------------------------------------');
  }

  const archivo = path.join(DATA_DIR, 'seguimiento_derivados.txt');
  fs.writeFileSync(archivo, lineas.join('\n'), 'utf-8');
  console.log(`\n💾 TXT: ${archivo}`);

  const archivoJson = path.join(DATA_DIR, 'seguimiento_derivados.json');
  fs.writeFileSync(archivoJson, JSON.stringify({ alertas, resultados }, null, 2), 'utf-8');
  console.log(`💾 JSON: ${archivoJson}`);

  if (alertas.length > 0) {
    const archivoAlertas = path.join(DATA_DIR, 'alertas.json');
    fs.writeFileSync(archivoAlertas, JSON.stringify(alertas, null, 2), 'utf-8');
    console.log(`🚨 Alertas: ${archivoAlertas}`);
  }
}

module.exports = { main };

if (require.main === module) {
  main();
}
