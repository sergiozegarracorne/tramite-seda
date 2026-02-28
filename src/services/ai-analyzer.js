const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

/**
 * Analiza un documento con IA para determinar si corresponde al usuario
 * Soporta Google Gemini y OpenAI
 */
async function analizarDocumento(documento) {
  const provider = process.env.AI_PROVIDER || 'gemini';
  const apiKey = process.env.AI_API_KEY;

  if (!apiKey || apiKey === 'tu_api_key') {
    return {
      analizado: false,
      error: 'API key de IA no configurada. Edita AI_API_KEY en .env'
    };
  }

  const prompt = construirPrompt(documento);

  try {
    let resultado;

    if (provider === 'gemini') {
      resultado = await llamarGemini(apiKey, prompt);
    } else if (provider === 'openai') {
      resultado = await llamarOpenAI(apiKey, prompt);
    } else {
      throw new Error(`Proveedor de IA no soportado: ${provider}`);
    }

    return {
      analizado: true,
      meCorresponde: resultado.meCorresponde,
      confianza: resultado.confianza,
      razon: resultado.razon,
      resumen: resultado.resumen,
      prioridad: resultado.prioridad,
      fechaAnalisis: new Date().toISOString()
    };

  } catch (error) {
    console.error('❌ Error analizando documento:', error.message);
    return {
      analizado: false,
      error: error.message
    };
  }
}

/**
 * Construye el prompt para la IA
 */
function construirPrompt(documento) {
  const area = process.env.USER_AREA || 'no especificada';
  const nombre = process.env.USER_NOMBRE || 'no especificado';

  return `Eres un asistente que analiza documentos del sistema de Trámite Documentario de SEDAPAL (empresa de agua potable de Lima, Perú).

CONTEXTO DEL USUARIO:
- Nombre: ${nombre}
- Área/Departamento: ${area}

DOCUMENTO A ANALIZAR:
${JSON.stringify(documento, null, 2)}

INSTRUCCIONES:
Analiza este documento y determina:
1. ¿Este documento corresponde o es relevante para el usuario (área: ${area})?
2. ¿Cuál es el nivel de confianza de tu análisis? (alto, medio, bajo)
3. ¿Por qué crees que le corresponde o no?
4. Resume brevemente de qué trata el documento
5. ¿Qué prioridad tiene? (alta, media, baja)

RESPONDE EXCLUSIVAMENTE en JSON con este formato:
{
  "meCorresponde": true/false,
  "confianza": "alto/medio/bajo",
  "razon": "explicación breve",
  "resumen": "resumen del documento en 1-2 líneas",
  "prioridad": "alta/media/baja"
}`;
}

/**
 * Llama a la API de Google Gemini
 */
async function llamarGemini(apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Gemini API error: ${response.status} - ${errorData}`);
  }

  const data = await response.json();
  const texto = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!texto) {
    throw new Error('Respuesta vacía de Gemini');
  }

  return JSON.parse(texto);
}

/**
 * Llama a la API de OpenAI
 */
async function llamarOpenAI(apiKey, prompt) {
  const url = 'https://api.openai.com/v1/chat/completions';

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`OpenAI API error: ${response.status} - ${errorData}`);
  }

  const data = await response.json();
  const texto = data.choices?.[0]?.message?.content;

  if (!texto) {
    throw new Error('Respuesta vacía de OpenAI');
  }

  return JSON.parse(texto);
}

/**
 * Analiza un lote de documentos y guarda los resultados
 */
async function analizarLote(documentos) {
  const resultados = [];

  for (const doc of documentos) {
    console.log(`🤖 Analizando documento: ${doc.numero || doc.id}...`);
    const analisis = await analizarDocumento(doc);
    doc.analisis = analisis;
    resultados.push({
      documento: doc.numero || doc.id,
      ...analisis
    });

    // Pequeña pausa entre llamadas para no saturar la API
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  // Actualizar archivo de datos con los análisis
  actualizarDatosConAnalisis(documentos);

  return resultados;
}

/**
 * Actualiza el archivo de documentos con los análisis
 */
function actualizarDatosConAnalisis(docsAnalizados) {
  const archivo = path.join(DATA_DIR, 'documentos.json');

  if (!fs.existsSync(archivo)) return;

  try {
    const datos = JSON.parse(fs.readFileSync(archivo, 'utf-8'));
    const mapa = new Map(datos.map(d => [d.id, d]));

    for (const doc of docsAnalizados) {
      if (mapa.has(doc.id)) {
        mapa.get(doc.id).analisis = doc.analisis;
      }
    }

    fs.writeFileSync(archivo, JSON.stringify(Array.from(mapa.values()), null, 2), 'utf-8');
    console.log('💾 Análisis guardados en documentos.json');
  } catch (error) {
    console.error('❌ Error guardando análisis:', error.message);
  }
}

module.exports = {
  analizarDocumento,
  analizarLote
};
