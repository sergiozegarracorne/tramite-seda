const express = require('express');
const router = express.Router();
const { analizarDocumento, analizarLote } = require('../services/ai-analyzer');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

function cargarSeguimiento() {
  const archivo = path.join(DATA_DIR, 'seguimiento_derivados.json');
  if (!fs.existsSync(archivo)) return { alertas: [], resultados: [] };
  return JSON.parse(fs.readFileSync(archivo, 'utf-8'));
}

/**
 * POST /api/analisis
 * Analiza documentos con IA
 */
router.post('/', async (req, res) => {
  try {
    const { registro, todos } = req.body;
    const data = cargarSeguimiento();
    let docsParaAnalizar = [];

    if (registro) {
      const doc = data.resultados.find(d => d.registro === registro);
      if (!doc) return res.status(404).json({ success: false, error: 'Documento no encontrado' });
      docsParaAnalizar = [doc];
    } else if (todos) {
      docsParaAnalizar = data.resultados;
    } else {
      return res.status(400).json({ success: false, error: 'Proporciona registro o todos=true' });
    }

    const resultados = await analizarLote(docsParaAnalizar);
    res.json({ success: true, total: resultados.length, resultados });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
