import { ConfigService } from '@nestjs/config';
import { LectorFotoService } from './lector-foto.service';

const config = (vars: Record<string, string>) => ({ get: (k: string) => vars[k] }) as unknown as ConfigService;

function respuesta(status: number, cuerpo: unknown) {
  const texto = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  return { status, ok: status < 400, text: async () => texto, json: async () => JSON.parse(texto) } as Response;
}

const salidaGemini = (texto: string) => ({ candidates: [{ content: { parts: [{ text: texto }] } }] });

describe('LectorFotoService con Gemini', () => {
  afterEach(() => jest.restoreAllMocks());

  it('si la API no acepta un formato de configuración prueba el siguiente y lee el JSON', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(respuesta(400, { error: { message: 'Invalid JSON payload received. Unknown name "responseFormat"' } }))
      .mockResolvedValueOnce(
        respuesta(200, salidaGemini('```json\n{"codigoBus":"088","hojas":[{"fecha":"2026-12-22","ruta":"GAPAL","descansa":false,"paradas":["A"],"vueltas":[["6:38"]]}]}\n```')),
      );
    const lector = new LectorFotoService(config({ GEMINI_API_KEY: 'k' }));

    const r = await lector.leer('AAAA', 'image/jpeg');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('gemini-3.8-flash:generateContent');
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe('k');
    expect(JSON.parse(String(init!.body)).contents[0].parts[0].inline_data).toEqual({ mime_type: 'image/jpeg', data: 'AAAA' });
    expect(r).toEqual({ codigoBus: '088', hojas: [expect.objectContaining({ fecha: '2026-12-22', vueltas: [['6:38']] })] });
  });

  it('avisa claro cuando se acaba el límite gratuito', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(respuesta(429, { error: { message: 'quota' } }));
    const lector = new LectorFotoService(config({ GEMINI_API_KEY: 'k' }));
    await expect(lector.leer('AAAA', 'image/jpeg')).rejects.toThrow('límite gratuito');
  });

  it('sin clave explica que se puede llenar a mano', async () => {
    const lector = new LectorFotoService(config({}));
    await expect(lector.leer('AAAA', 'image/jpeg')).rejects.toThrow('GEMINI_API_KEY');
  });
});
