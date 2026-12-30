import pool from '../db.js';
import { createPasswordAuth } from './passwordAuth.js';
export default createPasswordAuth(pool);
