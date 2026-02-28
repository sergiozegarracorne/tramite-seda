# ATDC SEDAPAL - Seguimiento de Documentos

Scraper automatizado para el sistema ATDC de SEDAPAL que extrae documentos derivados, rastrea la cadena de derivación y genera alertas cuando un documento se deriva a un usuario específico.

## 🚀 Instalación

```bash
npm install
npx playwright install chromium
```

## ⚙️ Configuración

Edita el archivo `.env`:

```env
# Credenciales ATDC
ATDC_URL=http://atdc.sedapal.com.pe/atdc/
ATDC_USER=tu_usuario
ATDC_PASS=tu_clave

# API
PORT=3000

# Scheduler (cron)
SCRAPE_INTERVAL=*/30 * * * *

# Alerta: nombre a buscar en columna "Derivado"
USER_NOMBRE=SERGIO ZEGARRA CORNE
```

## 📋 Uso

### Ejecutar seguimiento manual

```bash
npm run seguimiento
```

Esto hace:

1. 🔐 Login automático en ATDC
2. 📄 Navega a documentos derivados
3. 📋 Para cada documento, lee la pestaña "Seguimiento Documentos"
4. 🔍 Extrae la cadena de derivación (quién → a quién → cuándo)
5. 🚨 Genera alerta si tu nombre aparece en la columna "Derivado"
6. 💾 Guarda resultados en `data/seguimiento_derivados.txt` y `.json`

### Iniciar API con scheduler

```bash
npm run dev
```

La API corre en `http://localhost:3000` y ejecuta el seguimiento automáticamente según el intervalo configurado.

## 🔌 API Endpoints

| Método | Ruta                        | Descripción                           |
| ------ | --------------------------- | ------------------------------------- |
| GET    | `/api/documentos`           | Lista documentos con seguimiento      |
| GET    | `/api/documentos/alertas`   | Solo documentos derivados a tu nombre |
| GET    | `/api/documentos/:registro` | Detalle de un documento               |
| POST   | `/api/scrape`               | Ejecutar seguimiento manual           |
| GET    | `/api/health`               | Estado del servicio                   |

### Filtros en `/api/documentos`

- `?buscar=texto` — Busca en asunto, remitente o derivado
- `?registro=23395` — Filtra por número de registro
- `?alertas=true` — Solo documentos con alerta
- `?limite=5` — Limita resultados

## 📁 Estructura

```
tramite/
├── .env                          # Configuración
├── package.json
├── src/
│   ├── index.js                  # API Express + scheduler
│   ├── scraper/
│   │   └── seguimiento.js        # Script principal de scraping
│   ├── routes/
│   │   ├── documentos.js         # Endpoints de documentos
│   │   └── analisis.js           # Endpoints de análisis IA
│   └── services/
│       ├── scheduler.js          # Ejecución periódica (cron)
│       └── ai-analyzer.js        # Análisis con IA (futuro)
└── data/
    ├── seguimiento_derivados.txt  # Resultado en texto
    └── seguimiento_derivados.json # Resultado en JSON
```

## 📊 Ejemplo de salida

```
=========================================================
SEGUIMIENTO DE DOCUMENTOS - ATDC SEDAPAL
Consulta: 27/2/2026 2:42:05 p. m.
Documentos procesados: 10
=========================================================

🚨🚨🚨 ALERTA: 1 DOCUMENTO(S) DERIVADOS A SERGIO ZEGARRA CORNE 🚨🚨🚨

  ⚡ Reg.55881 | S/N | Exp.-
     Remitente: CARLOS GONZALEZ
     De: EQUIPO OPERACION Y MANT. REDES SURQUILLO
     Para: EQUIPO OPERACION Y MANT. REDES SURQUILLO → SERGIO ZEGARRA CORNE

=========================================================

📄 Reg.23395 | CARTA 009-2026 CSSOL | Tipo: CARTA
   Remitente: FARRO VAEZ MARCO ANDREE
   Cadena de derivación:
   [2] 27/02/2026 | De: RONALD KENNER,QUISPE YATACO → Para: ALVARO EFRAIN,CARDENAS CANALES
   [1] 27/02/2026 | De: FARRO VAEZ MARCO ANDREE → Para: RONALD KENNER,QUISPE YATACO
```
