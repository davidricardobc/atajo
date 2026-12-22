// Puerta del 3D: primero mira si el equipo puede, y solo entonces arranca el motor.
import { aPlana, faltaParaEl3d } from './equipo.js';

const falta = faltaParaEl3d();
if (!falta || !aPlana(falta)) import('./red3d.js');
