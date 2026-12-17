import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Roles, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import {
  AjustarPiezaDto, CrearBusDto, CrearChoferDto, CrearMantenimientoDto, EditarBusDto, EditarChoferDto,
} from './admin.dto';
import { AdminService } from './admin.service';

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private admin: AdminService) {}

  @Get('flota')
  flota(@UsuarioActual() u: UsuarioSesion) {
    return this.admin.resumenFlota(u.empresaId);
  }

  @Get('piezas')
  piezas() {
    return this.admin.piezas();
  }

  @Get('buses/:id')
  bus(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.admin.detalleBus(u.empresaId, id);
  }

  @Post('buses')
  crearBus(@UsuarioActual() u: UsuarioSesion, @Body() dto: CrearBusDto) {
    return this.admin.crearBus(u.empresaId, dto);
  }

  @Patch('buses/:id')
  editarBus(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: EditarBusDto) {
    return this.admin.editarBus(u.empresaId, id, dto);
  }

  @Patch('buses/:id/piezas/:piezaId')
  ajustarPieza(
    @UsuarioActual() u: UsuarioSesion,
    @Param('id', ParseIntPipe) id: number,
    @Param('piezaId', ParseIntPipe) piezaId: number,
    @Body() dto: AjustarPiezaDto,
  ) {
    return this.admin.ajustarPieza(u.empresaId, id, piezaId, dto);
  }

  @Get('choferes')
  choferes(@UsuarioActual() u: UsuarioSesion) {
    return this.admin.choferes(u.empresaId);
  }

  @Post('choferes')
  crearChofer(@UsuarioActual() u: UsuarioSesion, @Body() dto: CrearChoferDto) {
    return this.admin.crearChofer(u.empresaId, dto);
  }

  @Patch('choferes/:id')
  editarChofer(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: EditarChoferDto) {
    return this.admin.editarChofer(u.empresaId, id, dto);
  }

  @Get('reportes')
  reportes(@UsuarioActual() u: UsuarioSesion, @Query('pendientes') pendientes?: string) {
    return this.admin.reportes(u.empresaId, pendientes === 'true');
  }

  @Patch('reportes/:id/atender')
  atender(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.admin.atenderReporte(u.empresaId, id);
  }

  @Post('mantenimientos')
  mantenimiento(@UsuarioActual() u: UsuarioSesion, @Body() dto: CrearMantenimientoDto) {
    return this.admin.crearMantenimiento(u.empresaId, u.id, dto);
  }
}
