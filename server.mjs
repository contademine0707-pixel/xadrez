import express from 'express';
import { fileURLToPath } from 'node:url';
const app = express();
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
app.use(express.static(dist));
app.get('*', (req,res) => res.sendFile('index.html', {root:dist}));
app.listen(process.env.PORT || 3000, '0.0.0.0');
