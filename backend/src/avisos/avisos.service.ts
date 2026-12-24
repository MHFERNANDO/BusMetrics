import { Injectable, Logger } from '@nestjs/common';
import { TipoAviso } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FirebaseService } from './firebase.service';

export interface NuevoAviso {
  tipo: TipoAviso;
  titulo: string;
  cuerpo: string;
  ruta?: string;
  /** Identifica el hecho avisado: con la misma clave, a la misma persona no se le avisa dos veces. */
  clave?: string;
}

/** Guarda los avisos de cada usuario (campanita) y los envía a sus celulares. */
@Injectable()
export class AvisosService {
  private log = new Logger('Avisos');

  constructor(private prisma: PrismaService, private firebase: FirebaseService) {}

  /** Nunca lanza error: un aviso que falla no puede tumbar el reporte o el turno que lo originó. */
  async notificar(usuarioIds: number[], aviso: NuevoAviso): Promise<number> {
    try {
      const nuevos = await this.prisma.aviso.createManyAndReturn({
        data: [...new Set(usuarioIds)].map((usuarioId) => ({ ...aviso, usuarioId })),
        skipDuplicates: true,
        select: { usuarioId: true },
      });
      if (nuevos.length) await this.empujar(nuevos.map((n) => n.usuarioId), aviso);
      return nuevos.length;
    } catch (e) {
      this.log.error(`No se pudo avisar "${aviso.titulo}": ${(e as Error).message}`);
      return 0;
    }
  }

  private async empujar(usuarioIds: number[], a: NuevoAviso) {
    const celulares = await this.prisma.dispositivo.findMany({ where: { usuarioId: { in: usuarioIds } } });
    const r = await this.firebase.enviar(
      celulares.map((c) => c.token),
      { titulo: a.titulo, cuerpo: a.cuerpo, ruta: a.ruta, etiqueta: a.clave },
    );
    if (r.vencidos.length) await this.prisma.dispositivo.deleteMany({ where: { token: { in: r.vencidos } } });
    return r.enviados;
  }

  /** Avisa a todos los propietarios (administradores activos) de una empresa. */
  async notificarPropietarios(empresaId: number, aviso: NuevoAviso) {
    const admins = await this.prisma.usuario.findMany({
      where: { empresaId, rol: 'ADMIN', activo: true },
      select: { id: true },
    });
    return this.notificar(admins.map((a) => a.id), aviso);
  }

  async lista(usuarioId: number) {
    const [avisos, sinLeer, celulares] = await Promise.all([
      this.prisma.aviso.findMany({
        where: { usuarioId }, orderBy: { fecha: 'desc' }, take: 50,
        select: { id: true, tipo: true, titulo: true, cuerpo: true, ruta: true, leido: true, fecha: true },
      }),
      this.prisma.aviso.count({ where: { usuarioId, leido: false } }),
      this.prisma.dispositivo.count({ where: { usuarioId } }),
    ]);
    return { avisos, sinLeer, celulares, servidorListo: this.firebase.activo };
  }

  async marcarLeidos(usuarioId: number, id?: number) {
    await this.prisma.aviso.updateMany({ where: { usuarioId, leido: false, ...(id ? { id } : {}) }, data: { leido: true } });
    return { ok: true };
  }

  /** Un celular avisa solo a quien tiene la sesión abierta en él. */
  async registrarDispositivo(usuarioId: number, token: string) {
    await this.prisma.dispositivo.upsert({ where: { token }, create: { token, usuarioId }, update: { usuarioId } });
    return { ok: true };
  }

  async quitarDispositivo(token: string) {
    await this.prisma.dispositivo.deleteMany({ where: { token } });
    return { ok: true };
  }

  /** Aviso de prueba, para comprobar que llega al celular. */
  async prueba(usuarioId: number) {
    const aviso: NuevoAviso = {
      tipo: 'PRUEBA', titulo: 'Las notificaciones funcionan', cuerpo: 'Así le avisaremos cuando algo necesite su atención.',
    };
    await this.prisma.aviso.create({ data: { ...aviso, usuarioId } });
    const celulares = await this.prisma.dispositivo.count({ where: { usuarioId } });
    let enviados = 0;
    try {
      enviados = await this.empujar([usuarioId], aviso);
    } catch (e) {
      this.log.error((e as Error).message);
    }
    return { enviados, celulares, servidorListo: this.firebase.activo };
  }
}
