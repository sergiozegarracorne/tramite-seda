const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

/**
 * Carga los datos guardados de seguimiento
 */
function cargarSeguimiento() {
  const archivo = path.join(DATA_DIR, 'seguimiento_derivados.json');
  if (!fs.existsSync(archivo)) return { alertas: [], resultados: [] };
  return JSON.parse(fs.readFileSync(archivo, 'utf-8'));
}

/**
 * GET /api/documentos
 * Lista todos los documentos derivados con su seguimiento
 * Query params:
 *   - buscar: buscar en asunto/remitente
 *   - registro: filtrar por número de registro
 *   - limite: número máximo de resultados
 *   - alertas: si es "true", solo muestra los que tienen alerta
 */
router.get('/', (req, res) => {
  try {
    const data = cargarSeguimiento();
    let documentos = data.resultados || [];
    const { buscar, registro, limite, alertas } = req.query;

    // Solo alertas
    if (alertas === 'true') {
      const regsAlerta = (data.alertas || []).map(a => a.registro);
      documentos = documentos.filter(d => regsAlerta.includes(d.registro));
    }

    // Filtro por registro
    if (registro) {
      documentos = documentos.filter(d => d.registro === registro);
    }

    // Búsqueda por texto
    if (buscar) {
      const termino = buscar.toLowerCase();
      documentos = documentos.filter(d =>
        (d.asunto && d.asunto.toLowerCase().includes(termino)) ||
        (d.remitente && d.remitente.toLowerCase().includes(termino)) ||
        (d.seguimiento && d.seguimiento.some(s =>
          (s['Derivado'] || '').toLowerCase().includes(termino) ||
          (s['Remitente'] || '').toLowerCase().includes(termino)
        ))
      );
    }

    // Límite
    if (limite) {
      documentos = documentos.slice(0, parseInt(limite));
    }

    res.json({
      success: true,
      total: documentos.length,
      alertas: data.alertas || [],
      documentos
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/documentos/alertas
 * Devuelve solo los documentos derivados al usuario configurado
 */
router.get('/alertas', (req, res) => {
  try {
    const data = cargarSeguimiento();
    res.json({
      success: true,
      total: (data.alertas || []).length,
      alertas: data.alertas || []
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/documentos/:registro
 * Detalle de un documento por su registro
 */
router.get('/:registro', (req, res) => {
  try {
    const data = cargarSeguimiento();
    const doc = (data.resultados || []).find(d => d.registro === req.params.registro);

    if (!doc) {
      return res.status(404).json({ success: false, error: 'Documento no encontrado' });
    }

    res.json({ success: true, documento: doc });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
