import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import diagnosticRoutes from './routes/diagnosticRoutes';
import tutorRoutes from './routes/tutorRoutes';
import teacherRoutes from './routes/teacherRoutes';
import chatRoutes from './routes/chat';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AULA AI Backend' });
});

app.use('/', diagnosticRoutes);
app.use('/tutor', tutorRoutes);
app.use('/', teacherRoutes);
app.use('/api/chat', chatRoutes);

// Frontend compilado (imagen Docker): se sirve desde el mismo origen, con fallback de SPA.
const staticDir = process.env.STATIC_DIR || path.resolve(__dirname, '../public');
if (fs.existsSync(path.join(staticDir, 'index.html'))) {
  app.use(express.static(staticDir));
  app.get(/^\/(?!api\/|tutor\/).*/, (_req: Request, res: Response) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });
}

// Respuestas de error siempre en JSON (JSON malformado, rutas inexistentes, fallos inesperados):
// el frontend lee `error` y cae a su modo local en vez de recibir HTML.
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number })?.status;
  if (status === 400 || status === 413) {
    res.status(status).json({ error: 'Solicitud inválida' });
    return;
  }
  console.error('[Error no controlado]', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});