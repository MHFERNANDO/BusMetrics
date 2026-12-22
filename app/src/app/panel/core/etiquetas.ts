import { Confianza, Estado, Sintoma } from './modelos';

export const ESTADO_TEXTO: Record<Estado, string> = {
  OPTIMO: 'Óptimo',
  PREVENTIVO: 'Preventivo',
  CRITICO: 'Mandar al taller',
};

export const SINTOMA_TEXTO: Record<Sintoma, string> = {
  VIBRACION_FRENOS: 'Vibración en frenos',
  FUGA_AIRE: 'Fuga o ruido de aire',
  FALLA_PUERTA: 'Falla en puerta',
  TODO_NORMAL: 'Todo normal',
};

export const CONFIANZA_TEXTO: Record<Confianza, string> = {
  CATALOGO: 'valor del catálogo',
  BAJA: 'confianza baja',
  MEDIA: 'confianza media',
  ALTA: 'confianza alta',
};
