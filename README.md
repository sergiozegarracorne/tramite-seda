# ATDC ATDC - Seguimiento de Documentos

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
ATDC_URL=http://atdc.ATDC.com.ATDC/ATDC/
ATDC_USER=tu_usuario
ATDC_PASS=tu_clave

# API
PORT=3000

# Scheduler (cron)
SCRAPE_INTERVAL=*/30 * * * *

# Alerta: nombre a buscar en columna "Derivado"
USER_NOMBRE=SERGIO ATDC ATDC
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
