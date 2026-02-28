require("dotenv").config();
const express = require("express");
const cors = require("cors");
const documentosRouter = require("./routes/documentos");
const analisisRouter = require("./routes/analisis");
const { iniciarScheduler } = require("./services/scheduler");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Rutas
app.use("/api/documentos", documentosRouter);
app.use("/api/analisis", analisisRouter);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Info del sistema
app.get("/api", (req, res) => {
  res.json({
    nombre: "ATDC SEDAPAL - Seguimiento de Documentos",
    version: "2.0.0",
    endpoints: {
      documentos: {
        listar: "GET /api/documentos",
        alertas: "GET /api/documentos/alertas",
        detalle: "GET /api/documentos/:registro",
        scrapeManual: "POST /api/scrape",
      },
      sistema: {
        health: "GET /api/health",
        info: "GET /api",
      },
    },
  });
});

// Endpoint de scraping manual
app.post("/api/scrape", async (req, res) => {
  try {
    const { main: ejecutarSeguimiento } = require("./scraper/seguimiento");
    const { resultados, alertas } = await ejecutarSeguimiento();
    res.json({
      success: true,
      mensaje: `${resultados.length} documentos procesados, ${alertas.length} alertas`,
      alertas,
      total: resultados.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 API ATDC SEDAPAL corriendo en http://localhost:${PORT}`);
  console.log(`📋 Documentación: http://localhost:${PORT}/api`);

  // Iniciar scheduler si está configurado
  if (process.env.SCRAPE_INTERVAL) {
    iniciarScheduler();
    console.log(`⏰ Scheduler activo: ${process.env.SCRAPE_INTERVAL}`);
  }
});
