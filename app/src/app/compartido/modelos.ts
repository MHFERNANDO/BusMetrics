export type Rol = 'ADMIN' | 'CHOFER';

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  empresaId: number;
  empresa: string;
}

export interface Sesion {
  token: string;
  usuario: Usuario;
}

export interface DatosRegistro {
  nombre: string;
  email: string;
  password: string;
  empresa: string;
  buses: number;
}
