import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Rol } from '@prisma/client';

export const ES_PUBLICA = 'esPublica';
export const ROLES = 'roles';

/** Ruta sin login (solo /auth/login). */
export const Publica = () => SetMetadata(ES_PUBLICA, true);

/** Restringe un controlador o ruta a ciertos roles. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

export interface UsuarioSesion {
  id: number;
  empresaId: number;
  rol: Rol;
  nombre: string;
}

/** Inyecta el usuario que viene en el token. */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioSesion => ctx.switchToHttp().getRequest().usuario,
);
