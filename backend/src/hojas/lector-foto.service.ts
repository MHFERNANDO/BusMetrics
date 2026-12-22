import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface HojaLeida {
  fecha: string;
  ruta: string;
  descansa: boolean;
  paradas: string[];
  vueltas: string[][];
  nota?: string;
}

export interface ResultadoLectura {
  codigoBus: string | null;
  hojas: HojaLeida[];
}

const INSTRUCCIONES = `Esta foto tiene hojas de turnos impresas que una cooperativa de buses urbanos de Cuenca (Ecuador) entrega al propietario de un bus. Cada recuadro es un día.

Para cada recuadro extrae:
- fecha: el día impreso, en formato AAAA-MM-DD.
- ruta: el título de la hoja tal como está (por ejemplo "SALESIANOS - GAPAL (82%)" o "RICAURTE - BAÑOS LINEA 100").
- descansa: true si la hoja dice DESCANSA; en ese caso paradas y vueltas van vacías.
- paradas: los encabezados de las columnas que son lugares u horas de paso, en orden de izquierda a derecha (por ejemplo "Hora salida Salesianos", "Av. Loja", "Hora llegada Gapal"). NO incluyas columnas que no son horas de paso: código del bus, "INT." o "INTERVALO", "ITI.", ni ID de ruta.
- vueltas: una fila por vuelta, con las horas en formato H:MM alineadas con paradas. Si una celda está vacía, pon "".
- nota: textos sueltos útiles como "SALE 6:38 DE LA Y", "RESERVA" o el ID de ruta. Omítela si no hay.

También devuelve codigoBus: el número grande del bus (por ejemplo "088"), o vacío si no se ve.
Copia solo lo que está impreso. Si una hora no se lee con claridad, deja la celda vacía en lugar de adivinar.`;

/** Forma de la respuesta (JSON Schema), la misma para cualquier proveedor. */
const ESQUEMA = {
  type: 'object',
  properties: {
    codigoBus: { type: 'string', description: 'Número del bus, por ejemplo "088". Vacío si no se ve.' },
    hojas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fecha: { type: 'string', description: 'AAAA-MM-DD' },
          ruta: { type: 'string' },
          descansa: { type: 'boolean' },
          paradas: { type: 'array', items: { type: 'string' } },
          vueltas: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
          nota: { type: 'string' },
        },
        required: ['fecha', 'ruta', 'descansa', 'paradas', 'vueltas'],
      },
    },
  },
  required: ['codigoBus', 'hojas'],
};

const ERROR_LECTURA = 'No se pudo leer la foto. Intente con una foto más nítida o llene la hoja a mano.';

/** Saca el JSON de un texto, aunque venga dentro de ```json ... ```. */
function extraerJson(texto: string): unknown {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const ini = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  return JSON.parse(ini >= 0 && fin > ini ? limpio.slice(ini, fin + 1) : limpio);
}

/**
 * Lee la foto de las hojas impresas con un modelo de visión.
 * Proveedor por defecto: Google Gemini (tiene nivel gratuito). También se puede usar Anthropic.
 * Se elige con LECTOR_IA=gemini | anthropic en backend/.env.
 */
@Injectable()
export class LectorFotoService {
  private log = new Logger(LectorFotoService.name);

  constructor(private config: ConfigService) {}

  async leer(imagenBase64: string, tipo: string): Promise<ResultadoLectura> {
    const proveedor = (this.config.get<string>('LECTOR_IA') ?? 'gemini').toLowerCase();
    const crudo = proveedor === 'anthropic'
      ? await this.conAnthropic(imagenBase64, tipo)
      : await this.conGemini(imagenBase64, tipo);

    const r = crudo as Partial<ResultadoLectura> | null;
    if (!r || !Array.isArray(r.hojas)) throw new BadGatewayException('No encontramos hojas de turnos en la foto.');
    const codigo = typeof r.codigoBus === 'string' && r.codigoBus.trim() ? r.codigoBus.trim() : null;
    return { codigoBus: codigo, hojas: r.hojas as HojaLeida[] };
  }

  // ---------- Google Gemini ----------

  private async conGemini(imagen: string, tipo: string): Promise<unknown> {
    const clave = this.config.get<string>('GEMINI_API_KEY');
    if (!clave) {
      throw new ServiceUnavailableException(
        'La lectura de fotos no está configurada en el servidor (falta GEMINI_API_KEY). Puede llenar la hoja a mano.',
      );
    }
    const modelo = this.config.get<string>('GEMINI_MODEL') ?? 'gemini-3.8-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;
    const contents = [
      {
        role: 'user',
        parts: [
          { inline_data: { mime_type: tipo, data: imagen } },
          { text: `${INSTRUCCIONES}\n\nResponde solo con JSON que siga este esquema:\n${JSON.stringify(ESQUEMA)}` },
        ],
      },
    ];

    // La API de Gemini ha cambiado cómo se pide JSON estructurado; probamos la forma actual y luego las anteriores
    const configuraciones: (Record<string, unknown> | undefined)[] = [
      { responseFormat: { text: { mimeType: 'application/json', schema: ESQUEMA } } },
      { responseMimeType: 'application/json', responseJsonSchema: ESQUEMA },
      { responseMimeType: 'application/json' },
      undefined,
    ];

    for (const generationConfig of configuraciones) {
      const respuesta = await this.pedir(url, { 'x-goog-api-key': clave }, {
        contents,
        ...(generationConfig ? { generationConfig: { temperature: 0, ...generationConfig } } : {}),
      });
      const texto = await respuesta.text();

      if (respuesta.status === 400 && /Unknown name|Invalid JSON payload|responseFormat|responseJsonSchema|response_mime_type|responseMimeType/i.test(texto)) {
        continue; // Este formato de configuración no lo acepta: probar el siguiente
      }
      if (respuesta.status === 429) {
        throw new ServiceUnavailableException('Se alcanzó el límite gratuito de lecturas de Gemini. Espere un momento o llene la hoja a mano.');
      }
      if (!respuesta.ok) {
        this.log.error(`Gemini respondió ${respuesta.status}: ${texto.slice(0, 400)}`);
        throw new BadGatewayException(ERROR_LECTURA);
      }

      const cuerpo = JSON.parse(texto) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const salida = cuerpo.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      try {
        return extraerJson(salida);
      } catch {
        this.log.error(`Gemini no devolvió JSON válido: ${salida.slice(0, 300)}`);
        throw new BadGatewayException(ERROR_LECTURA);
      }
    }
    throw new BadGatewayException(ERROR_LECTURA);
  }

  // ---------- Anthropic (opcional) ----------

  private async conAnthropic(imagen: string, tipo: string): Promise<unknown> {
    const clave = this.config.get<string>('ANTHROPIC_API_KEY');
    if (!clave) {
      throw new ServiceUnavailableException(
        'La lectura de fotos no está configurada en el servidor (falta ANTHROPIC_API_KEY). Puede llenar la hoja a mano.',
      );
    }
    const respuesta = await this.pedir(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': clave, 'anthropic-version': '2023-06-01' },
      {
        model: this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 8000,
        tools: [{ name: 'guardar_hojas', description: 'Guarda los turnos leídos de la foto.', input_schema: ESQUEMA }],
        tool_choice: { type: 'tool', name: 'guardar_hojas' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: tipo, data: imagen } },
              { type: 'text', text: INSTRUCCIONES },
            ],
          },
        ],
      },
    );
    if (!respuesta.ok) {
      this.log.error(`Anthropic respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`);
      throw new BadGatewayException(ERROR_LECTURA);
    }
    const cuerpo = (await respuesta.json()) as { content?: { type: string; input?: unknown }[] };
    return cuerpo.content?.find((c) => c.type === 'tool_use')?.input ?? null;
  }

  private async pedir(url: string, cabeceras: Record<string, string>, cuerpo: unknown) {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...cabeceras },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(90_000),
      });
    } catch (e) {
      this.log.error(`No se pudo contactar el servicio de lectura: ${e}`);
      throw new BadGatewayException('No se pudo leer la foto ahora. Revise la conexión a internet del servidor o llene la hoja a mano.');
    }
  }
}
