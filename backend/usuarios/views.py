#views.py

import random
import pandas as pd
import re
import string
import json
import requests as http_requests
from datetime import date
from django.core.mail import send_mail
from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
from .models import Usuario  
from django.utils import timezone
from datetime import datetime, timedelta, time
from .models import Horario, BloqueHorario, Area, Asignatura, HorarioAdicional, CancelacionBloque
from .models import PermisoHorario, Periodo, PermisoDocente, Asesoria, AsesoriaBloque, UsuarioPeriodo
from .models import GrupoInvestigacion
from django.core.exceptions import ObjectDoesNotExist
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from email.mime.image import MIMEImage
from django.conf import settings
from django.db import transaction
from django.http import HttpResponse
import csv
from django.db.models import Q
from django.contrib.auth.decorators import login_required
from django.db.models import Prefetch
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.db.models import Min, Max

from django.shortcuts import get_object_or_404
from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
import os
import zipfile
import io
from docx.oxml.ns import qn

import socket
import dns.resolver
import smtplib
from email.mime.text import MIMEText

from rest_framework.decorators import api_view
from rest_framework.response import Response


#---------------------------------------------------------------------
MESES_ES = {
    1: 'enero', 2: 'febrero', 3: 'marzo', 4: 'abril',
    5: 'mayo', 6: 'junio', 7: 'julio', 8: 'agosto',
    9: 'septiembre', 10: 'octubre', 11: 'noviembre', 12: 'diciembre'
}

def _formatear_fecha_es(fecha):
    """Convierte un objeto date a string en español. Ej: 'lunes, 10 de marzo de 2025'"""
    DIAS_ES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
    dia_semana = DIAS_ES[fecha.weekday()]
    mes = MESES_ES[fecha.month]
    return f"{dia_semana}, {fecha.day} de {mes} de {fecha.year}"

def _formatear_hora_12h(hora):
    """Convierte un objeto time a string 12h. Ej: 11:45 am, 12:00 pm"""
    h = hora.hour
    m = hora.minute
    sufijo = 'am' if h < 12 else 'pm'
    h12 = h % 12 or 12
    return f"{h12}:{m:02d} {sufijo}"

#----------------------------------------------------------------------


# ─────────────────────────────────────────────────────────────────────────────
# HELPER – Investigación
# Solo el Director de Ingeniería de Sistemas puede gestionar grupos de investigación
# ─────────────────────────────────────────────────────────────────────────────
def _es_director_sistemas(usuario, periodo_activo):
    """
    Devuelve (True, subtipo) si el usuario es Director de Ing.Sistemas en el
    periodo activo, o (False, mensaje_error) en caso contrario.
    """
    try:
        up = UsuarioPeriodo.objects.get(usuario=usuario, periodo=periodo_activo)
    except UsuarioPeriodo.DoesNotExist:
        return False, "No estás registrado como Director en el periodo activo."

    if up.rol != "Director":
        return False, "Solo los Directores pueden gestionar grupos de investigación."

    if up.subtipo_director != "Director de Ing.Sistemas":
        return False, (
            "Solo el Director de Ingeniería de Sistemas puede gestionar "
            "grupos de investigación."
        )

    return True, up.subtipo_director

def _es_asignatura_investigacion(asignatura):
    """Retorna True si la asignatura pertenece al área de investigación."""
    nombre_area = asignatura.area.nombre.lower()
    return "investigación" in nombre_area or "investigacion" in nombre_area


def _get_grupo_investigacion(estudiante, asignatura, periodo):
    """
    Devuelve el GrupoInvestigacion activo del estudiante para la asignatura
    y periodo dados, o None si no existe.
    """
    return GrupoInvestigacion.objects.filter(
        asignatura=asignatura,
        periodo=periodo,
        estudiantes=estudiante,
        estado="Activo",
    ).first()


def _serializar_participantes_asesoria(asesoria):
    """
    Devuelve una lista de dicts con los participantes (estudiantes) de una asesoría,
    ya sea individual o grupal. Usa el histórico si el grupo fue eliminado.
    """
    if asesoria.grupo_investigacion:
        return [
            {
                "id":             e.id,
                "nombre_usuario": e.nombre_usuario,
                "correo":         e.correo,
                "semestre":       e.semestre or "",
                "grupo":          e.grupo or "",
            }
            for e in asesoria.grupo_investigacion.estudiantes.all()
        ]
    elif asesoria.estudiante:
        return [{
            "id":             asesoria.estudiante.id,
            "nombre_usuario": asesoria.estudiante.nombre_usuario,
            "correo":         asesoria.estudiante.correo,
            "semestre":       asesoria.estudiante.semestre or "",
            "grupo":          asesoria.estudiante.grupo or "",
        }]
    elif asesoria.participantes_historicos:
        # Grupo eliminado: devolver los datos guardados como histórico
        return asesoria.participantes_historicos
    return []

def obtener_festivos_colombia(año):
    """
    Obtiene los festivos de Colombia para un año dado usando la API pública de Nager.Date.
    Retorna un set de objetos date.
    """
    try:
        url = f"https://date.nager.at/api/v3/PublicHolidays/{año}/CO"
        response = http_requests.get(url, timeout=5)
        if response.status_code == 200:
            festivos = response.json()
            return {date.fromisoformat(f["date"]) for f in festivos}
    except Exception:
        pass
    return set()


def es_festivo(fecha, festivos_set):
    """Retorna True si la fecha dada está en el conjunto de festivos."""
    return fecha in festivos_set

@csrf_exempt
def registrar_horario(request):
    if request.method == "POST":
        try:
            if not request.user.is_authenticated:
                return JsonResponse({"mensaje": "No autorizado"}, status=401)

            if request.user.rol != "Docente":
                return JsonResponse({"mensaje": "Solo los docentes pueden registrar horarios"}, status=403)

            try:
                permiso = PermisoDocente.objects.get(docente=request.user)
                if not permiso.puede_crear_horarios:
                    return JsonResponse({"mensaje": "No tiene permiso para crear horarios"}, status=403)
            except PermisoDocente.DoesNotExist:
                return JsonResponse({"mensaje": "No tiene permiso para crear horarios"}, status=403)

            data = json.loads(request.body)
            dia = data.get("dia")
            hora_inicio_str = data.get("hora_inicio")
            hora_fin_str = data.get("hora_fin")
            lugar = data.get("lugar")
            docente_id = request.user.id

            if not lugar:
                return JsonResponse({"mensaje": "El lugar de encuentro es obligatorio"}, status=400)

            dias_validos = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]
            if dia not in dias_validos:
                return JsonResponse({"mensaje": "Día no válido. Debe ser de lunes a viernes."}, status=400)

            hora_inicio = datetime.strptime(hora_inicio_str, "%H:%M").time()
            hora_fin = datetime.strptime(hora_fin_str, "%H:%M").time()

            hora_min = time(7, 0)
            hora_max = time(20, 0)

            if hora_inicio < hora_min or hora_inicio > hora_max:
                return JsonResponse({"mensaje": "La hora de inicio debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_fin < hora_min or hora_fin > hora_max:
                return JsonResponse({"mensaje": "La hora de fin debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_inicio >= hora_fin:
                return JsonResponse({"mensaje": "La hora de inicio debe ser anterior a la hora de fin"}, status=400)

            inicio_minutos = hora_inicio.hour * 60 + hora_inicio.minute
            fin_minutos = hora_fin.hour * 60 + hora_fin.minute
            diferencia_minutos = fin_minutos - inicio_minutos

            if diferencia_minutos < 15:
                return JsonResponse({"mensaje": "La duración mínima debe ser de 15 minutos"}, status=400)

            if diferencia_minutos % 15 != 0:
                return JsonResponse({"mensaje": "La duración debe ser múltiplo de 15 minutos (15, 30, 45, 60 minutos, etc.)"}, status=400)

            periodo_obj = Periodo.objects.filter(
                fecha_fin__gte=timezone.now().date(), activo=True
            ).order_by('fecha_inicio').first()
            if not periodo_obj:
                return JsonResponse({"mensaje": "No hay periodo vigente"}, status=400)

            fecha_inicio_periodo = periodo_obj.fecha_inicio
            fecha_fin_periodo = periodo_obj.fecha_fin
            fecha_hoy = timezone.now().date()

            # ── Obtener festivos de todos los años que abarca el período ──────
            años_periodo = set(range(fecha_inicio_periodo.year, fecha_fin_periodo.year + 1))
            festivos = set()
            for año in años_periodo:
                festivos |= obtener_festivos_colombia(año)

            dias_semana = {
                "Lunes": 0, "Martes": 1, "Miércoles": 2,
                "Jueves": 3, "Viernes": 4,
            }
            dia_seleccionado = dias_semana[dia]

            # Construir todas las fechas del período para ese día de la semana,
            # excluyendo festivos
            fechas_totales = []
            fechas_excluidas_festivo = []
            current_date = fecha_inicio_periodo
            while current_date <= fecha_fin_periodo:
                if current_date.weekday() == dia_seleccionado:
                    if es_festivo(current_date, festivos):
                        fechas_excluidas_festivo.append(current_date)
                    else:
                        fechas_totales.append(current_date)
                current_date += timedelta(days=1)

            # Fechas futuras (para validaciones de última semana y solapamientos)
            fechas_a_registrar = [f for f in fechas_totales]

            # Validar si es la última semana del período
            dias_para_fin = (fecha_fin_periodo - fecha_hoy).days
            if dias_para_fin <= 6:
                import pytz
                from datetime import datetime as dt
                tz_local = pytz.timezone('America/Bogota')
                hora_actual_local = dt.now(tz_local).time()

                fechas_validas = []
                for f in fechas_a_registrar:
                    if f < fecha_hoy:
                        continue
                    if f == fecha_hoy and hora_inicio <= hora_actual_local:
                        continue
                    fechas_validas.append(f)

                if not fechas_validas:
                    return JsonResponse({
                        "mensaje": "Estás en la última semana del periodo y todas las fechas o horas del horario ya pasaron"
                    }, status=400)

            # Validación de solapamiento (solo fechas futuras, solo horarios regulares)
            fechas_con_conflicto = []
            for fecha in fechas_totales:
                if fecha < fecha_hoy:
                    continue
                horarios_solapados = Horario.objects.filter(
                    docente_id=docente_id,
                    periodo=periodo_obj,
                    fecha=fecha
                ).filter(
                    hora_inicio__lt=hora_fin,
                    hora_fin__gt=hora_inicio
                )
                if horarios_solapados.exists():
                    fechas_con_conflicto.append(fecha.strftime('%Y-%m-%d'))

            if fechas_con_conflicto:
                return JsonResponse({
                    "mensaje": f"Ya existen horarios regulares en las siguientes fechas: {', '.join(fechas_con_conflicto)}. No se puede crear el horario regular."
                }, status=400)

            # Crear horarios y bloques para todas las fechas (excluyendo festivos)
            for fecha in fechas_totales:
                horario = Horario.objects.create(
                    docente_id=docente_id,
                    periodo=periodo_obj,
                    dia=dia,
                    fecha=fecha,
                    hora_inicio=hora_inicio,
                    hora_fin=hora_fin
                )
                current_time = datetime.combine(fecha, hora_inicio)
                end_time = datetime.combine(fecha, hora_fin)
                while current_time < end_time:
                    BloqueHorario.objects.create(
                        horario=horario,
                        fecha=fecha,
                        hora_inicio=current_time.time(),
                        hora_fin=(current_time + timedelta(minutes=15)).time(),
                        lugar=lugar
                    )
                    current_time += timedelta(minutes=15)

            # Construir mensaje de respuesta informativo
            mensaje = "Horarios registrados con éxito"
            if fechas_excluidas_festivo:
                fechas_fmt = ", ".join(f.strftime('%d/%m/%Y') for f in fechas_excluidas_festivo)
                mensaje += f". Se excluyeron {len(fechas_excluidas_festivo)} fecha(s) festiva(s): {fechas_fmt}"

            return JsonResponse({"mensaje": mensaje}, status=201)

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


def eliminar_horarios_fuera_periodo():
    """Elimina los horarios que estén fuera del periodo vigente"""
    try:
        # Obtener el periodo vigente
        periodo_vigente = Periodo.objects.filter(activo=True).first()
        
        if not periodo_vigente:
            return False
            
        # Nunca eliminar horarios que tengan asesorías asociadas (guardan historial)
        horarios_con_asesorias = set(
            Horario.objects.filter(
                bloques__asesorias_bloques__isnull=False
            ).values_list('id', flat=True).distinct()
        )

        # Eliminar horarios fuera del rango de fechas del periodo, solo si no tienen historial
        Horario.objects.filter(
            fecha__lt=periodo_vigente.fecha_inicio
        ).exclude(id__in=horarios_con_asesorias).delete()

        Horario.objects.filter(
            fecha__gt=periodo_vigente.fecha_fin
        ).exclude(id__in=horarios_con_asesorias).delete()
        
        return True
    except Exception as e:
        print(f"Error al eliminar horarios fuera del periodo: {str(e)}")
        return False



@csrf_exempt
def limpiar_horarios_endpoint(request):
    """
    Endpoint para eliminar horarios pasados y fuera del periodo vigente.
    NOTA: Esta función debe importar y usar la función eliminar_horarios_fuera_periodo
    que debe estar definida en otro lugar de tu código.
    """
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
        
    if request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No tiene permisos suficientes"}, status=403)
    
    # Validar periodo activo
    periodo_activo, error_response = validar_periodo_activo()
    if error_response:
        return error_response
    
    try:
        # Nunca eliminar horarios que tengan asesorías asociadas (guardan historial)
        horarios_con_asesorias = set(
            Horario.objects.filter(
                bloques__asesorias_bloques__isnull=False
            ).values_list('id', flat=True).distinct()
        )
        horarios_adicionales_con_asesorias = set(
            HorarioAdicional.objects.filter(
                bloques__asesorias_bloques__isnull=False
            ).values_list('id', flat=True).distinct()
        )

        horarios_eliminados = Horario.objects.exclude(periodo=periodo_activo).exclude(
            id__in=horarios_con_asesorias
        ).delete()
        horarios_adicionales_eliminados = HorarioAdicional.objects.exclude(periodo=periodo_activo).exclude(
            id__in=horarios_adicionales_con_asesorias
        ).delete()

        return JsonResponse({
            "mensaje": "Horarios sin historial fuera de periodo eliminados correctamente",
            "horarios_regulares_eliminados": horarios_eliminados[0],
            "horarios_adicionales_eliminados": horarios_adicionales_eliminados[0],
            "periodo_activo": periodo_activo.codigo
        }, status=200)
    except Exception as e:
        return JsonResponse({
            "mensaje": f"Error al limpiar horarios: {str(e)}"
        }, status=500)
    
    
def generar_contraseña(longitud=8):
    """Genera una contraseña aleatoria con letras y números."""
    caracteres = string.ascii_letters + string.digits
    return ''.join(random.choice(caracteres) for _ in range(longitud))

def extraer_semestre_grupo(codigo):
    """
    Extrae el semestre y grupo de un código como "1-A-M"
    Retorna tupla (semestre, grupo) o (None, None) si no puede extraer
    """
    if not codigo:
        return None, None
    
    # Patrón para extraer número-letra del formato "1-A-M"
    patron = r'^(\d+)-([A-Za-z])'
    match = re.match(patron, str(codigo).strip())
    
    if match:
        semestre = match.group(1)
        grupo = match.group(2).upper()  # Convertir a mayúscula
        return semestre, grupo
    
    return None, None

@csrf_exempt
def importar_estudiantes_excel(request):
    """Importa estudiantes desde un archivo Excel - SOLO ESTUDIANTES NUEVOS SIN REGISTRO PREVIO"""
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        if 'archivo' not in request.FILES:
            return JsonResponse({"mensaje": "No se ha enviado ningún archivo"}, status=400)
        
        archivo = request.FILES['archivo']
        
        if not archivo.name.endswith(('.xlsx', '.xls')):
            return JsonResponse({"mensaje": "El archivo debe ser de formato Excel (.xlsx o .xls)"}, status=400)
        
        try:
            df = pd.read_excel(archivo)
            indices_columnas = {'A': 0, 'H': 7, 'M': 12, 'C': 2}
            
            max_indice = max(indices_columnas.values())
            if len(df.columns) <= max_indice:
                return JsonResponse({
                    "mensaje": f"El archivo no tiene suficientes columnas. Se requieren al menos {max_indice + 1} columnas"
                }, status=400)
            
            codigo_periodo_excel = None
            for index, row in df.iterrows():
                codigo_temp = str(row.iloc[indices_columnas['A']]).strip() if pd.notna(row.iloc[indices_columnas['A']]) else ""
                if codigo_temp and codigo_temp != "nan":
                    codigo_periodo_excel = codigo_temp
                    break
            
            # VALIDACIÓN ESTRICTA: DEBE USAR EL PERIODO ACTIVO
            periodo_activo = obtener_periodo_activo()
            
            if not periodo_activo:
                return JsonResponse({
                    "mensaje": "ERROR: No hay ningún periodo activo en el sistema. Por favor, active un periodo antes de importar estudiantes."
                }, status=400)
            
            if codigo_periodo_excel:
                if codigo_periodo_excel != periodo_activo.codigo:
                    return JsonResponse({
                        "mensaje": f"ERROR DE PERIODO: El código del periodo en el Excel ({codigo_periodo_excel}) NO coincide con el periodo activo actual ({periodo_activo.codigo}). Por favor, actualice el archivo Excel con el código del periodo activo o cambie el periodo activo en el sistema.",
                        "detalles": {
                            "periodo_excel": codigo_periodo_excel,
                            "periodo_activo": periodo_activo.codigo,
                            "accion_requerida": "Modifique la columna A del Excel para que contenga el código del periodo activo"
                        }
                    }, status=400)
            
            periodo = periodo_activo
            uso_periodo_por_defecto = not bool(codigo_periodo_excel)
            
            resultados = {
                'exitosos': 0,
                'errores': 0,
                'detalles_errores': [],
                'estudiantes_creados': [],
                'usuarios_existentes': [],  # ⭐ NUEVA CATEGORÍA
                'correos_invalidos': [],
                'periodo': periodo.codigo,
                'codigo_periodo_excel': codigo_periodo_excel,
                'uso_periodo_por_defecto': uso_periodo_por_defecto
            }
            
            with transaction.atomic():
                for index, row in df.iterrows():
                    try:
                        nombre = str(row.iloc[indices_columnas['H']]).strip() if pd.notna(row.iloc[indices_columnas['H']]) else ""
                        correo = str(row.iloc[indices_columnas['M']]).strip() if pd.notna(row.iloc[indices_columnas['M']]) else ""
                        codigo_semestre_grupo = str(row.iloc[indices_columnas['C']]).strip() if pd.notna(row.iloc[indices_columnas['C']]) else ""
                        
                        if not nombre or nombre == "nan":
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Nombre vacío o inválido")
                            continue
                        
                        if not correo or correo == "nan" or "@" not in correo:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Correo vacío o inválido")
                            continue
                        
                        correo_valido, mensaje_validacion = validar_correo_completo(correo)
                        if not correo_valido:
                            resultados['errores'] += 1
                            resultados['correos_invalidos'].append({
                                'fila': index + 2,
                                'correo': correo,
                                'razon': mensaje_validacion
                            })
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Correo inválido - {mensaje_validacion}")
                            continue
                        
                        semestre, grupo = extraer_semestre_grupo(codigo_semestre_grupo)
                        if not semestre or not grupo:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: No se pudo extraer semestre y grupo de '{codigo_semestre_grupo}'")
                            continue
                        
                        semestres_validos = [choice[0] for choice in Usuario.SEMESTRES]
                        if semestre not in semestres_validos:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Semestre '{semestre}' no es válido")
                            continue
                        
                        # ⭐ VALIDACIÓN: RECHAZAR SI EL CORREO YA EXISTE EN CUALQUIER PERIODO
                        usuario_existente = Usuario.objects.filter(correo=correo).first()
                        
                        if usuario_existente:
                            periodos_usuario = usuario_existente.periodos.all()
                            periodos_codigos = [p.codigo for p in periodos_usuario]
                            
                            resultados['errores'] += 1
                            resultados['usuarios_existentes'].append({
                                'fila': index + 2,
                                'nombre': nombre,
                                'correo': correo,
                                'periodos_registrados': periodos_codigos,
                                'rol_actual': usuario_existente.rol
                            })
                            resultados['detalles_errores'].append(
                                f"Fila {index + 2}: Ya existe un usuario con el correo {correo} registrado en periodo(s): {', '.join(periodos_codigos)}. Esta función solo importa estudiantes nuevos."
                            )
                            continue
                        
                        # ⭐ SOLO SI NO EXISTE, CREAR EL NUEVO ESTUDIANTE
                        contraseña = generar_contraseña()
                        
                        nuevo_estudiante = Usuario(
                            nombre_usuario=nombre,
                            correo=correo,
                            rol="Estudiante",
                            semestre=semestre,
                            grupo=grupo,
                            is_active=True,
                            is_staff=False,
                            is_superuser=False
                        )
                        
                        nuevo_estudiante.set_password(contraseña)
                        nuevo_estudiante.save()
                        nuevo_estudiante.periodos.add(periodo)
                        
                        # ACTUALIZAR EN UsuarioPeriodo
                        nuevo_estudiante.actualizar_datos_periodo(
                            periodo=periodo,
                            rol="Estudiante",
                            semestre=semestre,
                            grupo=grupo
                        )
                        
                        context = {
                            'nombre_usuario': nuevo_estudiante.nombre_usuario,
                            'correo':         correo,
                            'contraseña':     contraseña,
                            'semestre':       nuevo_estudiante.get_semestre_display(),
                            'grupo':          nuevo_estudiante.grupo,
                            'periodo':        periodo.codigo,
                        }

                        html_content = render_to_string('emails/importar_estudiantes_excel.html', context)

                        try:
                            msg = EmailMultiAlternatives(
                                subject="Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
                                body="",
                                from_email="academicadvisingcesmag@gmail.com",
                                to=[correo],
                            )
                            msg.attach_alternative(html_content, "text/html")

                            logo_paths = {
                                'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                                'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                            }
                            for cid, path in logo_paths.items():
                                with open(path, 'rb') as f:
                                    img = MIMEImage(f.read())
                                    img.add_header('Content-ID', f'<{cid}>')
                                    img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                                    msg.attach(img)

                            msg.send(fail_silently=False)
                            correo_enviado = True
                        except Exception as e:
                            nuevo_estudiante.delete()
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Error al enviar correo - {str(e)}. Estudiante no creado.")
                            continue
                        
                        resultados['exitosos'] += 1
                        resultados['estudiantes_creados'].append({
                            'nombre': nombre,
                            'correo': correo,
                            'semestre': semestre,
                            'grupo': grupo,
                            'correo_enviado': correo_enviado,
                            'correo_verificado': True,
                            'periodo': periodo.codigo
                        })
                        
                    except Exception as e:
                        resultados['errores'] += 1
                        resultados['detalles_errores'].append(f"Fila {index + 2}: Error inesperado: {str(e)}")
                        continue
            
            mensaje_final = f"Importación completada para el periodo {periodo.codigo}"
            if uso_periodo_por_defecto:
                mensaje_final += f" (periodo activo por defecto - no se encontró código en columna A)"
            else:
                mensaje_final += f" (código validado desde Excel)"
            
            mensaje_final += f". {len(resultados['estudiantes_creados'])} estudiantes nuevos creados"
            
            if resultados['errores'] > 0:
                mensaje_final += f", {resultados['errores']} errores encontrados"
                if len(resultados['usuarios_existentes']) > 0:
                    mensaje_final += f" ({len(resultados['usuarios_existentes'])} usuarios ya existían en el sistema)"
                if len(resultados['correos_invalidos']) > 0:
                    mensaje_final += f" ({len(resultados['correos_invalidos'])} correos inválidos)"
            
            return JsonResponse({
                "mensaje": mensaje_final,
                "resultados": resultados
            }, status=200)
            
        except Exception as e:
            return JsonResponse({
                "mensaje": f"Error al procesar el archivo: {str(e)}"
            }, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


# Función auxiliar para verificar correos de forma masiva (opcional)
def verificar_correos_masivo(correos_lista):
    """
    Verifica una lista de correos de forma más eficiente
    Útil para importaciones masivas
    """
    resultados = {}
    for correo in correos_lista:
        es_valido, mensaje = validar_correo_completo(correo)
        resultados[correo] = {
            'valido': es_valido,
            'mensaje': mensaje
        }
    return resultados

@csrf_exempt
def obtener_plantilla_estudiantes(request):
    """Devuelve información sobre el formato esperado del archivo Excel"""
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        formato_info = {
            "descripcion": "Formato esperado para el archivo Excel de importación de estudiantes",
            "columnas_requeridas": {
                "C": {
                    "descripcion": "Código de semestre y grupo",
                    "formato": "Número-Letra-Otro (ej: 1-A-M, 2-B-T)",
                    "extraccion": "Se extraerá el número (semestre) y la primera letra (grupo)"
                },
                "H": {
                    "descripcion": "Nombre completo del estudiante",
                    "formato": "Texto libre"
                },
                "M": {
                    "descripcion": "Correo electrónico institucional",
                    "formato": "email@dominio.com"
                }
            },
            "semestres_validos": [f"{i} - {desc}" for i, desc in Usuario.SEMESTRES],
            "notas_importantes": [
                "El archivo debe ser formato Excel (.xlsx o .xls)",
                "Se asignará automáticamente el rol 'Estudiante'",
                "Se generará una contraseña aleatoria para cada estudiante",
                "Se enviará un correo con las credenciales a cada estudiante",
                "Se asignará automáticamente al período activo actual"
            ]
        }
        
        return JsonResponse(formato_info)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def recuperar_contraseña(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
            correo = data.get("correo")
            
            usuario = Usuario.objects.filter(correo=correo).first()
            if usuario:
                nueva_contraseña = generar_contraseña()
                usuario.set_password(nueva_contraseña)
                usuario.save()
                
                context = {
                    'correo':          correo,
                    'nueva_contraseña': nueva_contraseña,
                }

                html_content = render_to_string('emails/recuperar_contrasena.html', context)

                try:
                    msg = EmailMultiAlternatives(
                        subject="Recuperación de Contraseña — Sistema de Asesorías CESMAG",
                        body="",
                        from_email="academicadvisingcesmag@gmail.com",
                        to=[correo],
                    )
                    msg.attach_alternative(html_content, "text/html")

                    logo_paths = {
                        'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                        'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                    }
                    for cid, path in logo_paths.items():
                        with open(path, 'rb') as f:
                            img = MIMEImage(f.read())
                            img.add_header('Content-ID', f'<{cid}>')
                            img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                            msg.attach(img)

                    msg.send(fail_silently=False)

                except Exception as e:
                    return JsonResponse({"mensaje": f"Error al enviar el correo: {str(e)}"}, status=500)
                return JsonResponse({"mensaje": "Se ha enviado una nueva contraseña a tu correo."}, status=200)
            else:
                return JsonResponse({"mensaje": "El correo ingresado no está registrado."}, status=404)
        
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos."}, status=400)
    
    return JsonResponse({"mensaje": "Usa el método POST para recuperar la contraseña."}, status=405)

def extraer_rol(nombre):
    """Extrae el rol del nombre, asumiendo que viene entre corchetes al final."""
    if "[Estudiante]" in nombre:
        return "Estudiante"
    elif "[Docente]" in nombre:
        return "Docente"
    return "Estudiante"  # Valor por defecto

def enviar_correo(request):
    usuarios = {
        "hylizcano.1799@unicesmag.edu.co": "Hector Yurbrainer Lizcano Agudelo [Estudiante]",
        "hmsolarte.5416@unicesmag.edu.co": "Hector Mauricio Solarte Muñoz [Docente]",
        # Agrega más usuarios aquí
    }

    contraseñas = {}

    for correo, nombre in usuarios.items():
        contraseña = generar_contraseña()
        rol = extraer_rol(nombre)  # Extraer rol desde el nombre

        # Buscar si el usuario ya existe
        usuario, creado = Usuario.objects.get_or_create(correo=correo)
        
        # Si el usuario ya existía, actualizar el rol y la contraseña
        usuario.rol = rol
        usuario.set_password(contraseña)  # Guarda la contraseña encriptada
        usuario.save()

        contraseñas[correo] = contraseña  # Guardamos en el diccionario
        
        send_mail(
            "Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
            f"Tu contraseña por defecto es: {contraseña}\nTu rol es: {rol}",
            "academicadvisingcesmag@gmail.com",
            [correo],
            fail_silently=False,
        )

    return JsonResponse({"mensaje": "Correos enviados y usuarios actualizados", "contraseñas": contraseñas})

# Modificar la función login_usuario en views.py
@csrf_exempt
def login_usuario(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
            correo = data.get("correo")
            contraseña = data.get("contraseña")
            usuario = Usuario.objects.filter(correo=correo).first()
            
            # Verificar si el usuario existe y la contraseña es correcta
            if usuario and usuario.check_password(contraseña):
                # Verificar si la cuenta está activa
                if not usuario.is_active:
                    return JsonResponse({"mensaje": "La cuenta está inactiva. Contacte al administrador."}, status=401) #403-Cambio
                
                # Si la cuenta está activa, proceder con el inicio de sesión
                from django.contrib.auth import login
                login(request, usuario)
                
                # Incluir subtipo_director en la respuesta
                return JsonResponse({
                    "mensaje": "Inicio de sesión exitoso", 
                    "rol": usuario.rol,
                    "nombre_usuario": usuario.nombre_usuario,
                    "correo": usuario.correo,
                    "subtipo_director": usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else ""
                }, status=200)
            else:
                return JsonResponse({"mensaje": "El correo o la contraseña no son correctos"}, status=401)
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
    return JsonResponse({"mensaje": "Usa el método POST para iniciar sesión"}, status=405)

# También asegúrate de incluir el subtipo_director en verificar_sesion
@csrf_exempt
def verificar_sesion(request):
    # Verifica si hay una sesión activa
    if request.user.is_authenticated:
        return JsonResponse({
            "autenticado": True,
            "usuario": {
                "correo": request.user.correo,
                "rol": request.user.rol,
                "nombre_usuario": request.user.nombre_usuario,
                "subtipo_director": request.user.subtipo_director if hasattr(request.user, 'subtipo_director') else ""
            }
        })
    else:
        return JsonResponse({"autenticado": False}, status=401)
    
# Añadir a views.py
@csrf_exempt
def logout_usuario(request):
    from django.contrib.auth import logout
    logout(request)
    return JsonResponse({"mensaje": "Sesión cerrada correctamente"})


@csrf_exempt
def obtener_horarios(request):
    if request.method == "GET":
        try:
            if not request.user.is_authenticated:
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            # Obtener el docente actual
            docente_id = request.user.id
            
            # Obtener el periodo vigente
            periodo_vigente = Periodo.objects.filter(activo=True).first()
            
            if not periodo_vigente:
                return JsonResponse({"mensaje": "No hay un periodo vigente configurado"}, status=400)
            
            # Obtener la fecha y hora actual
            ahora = timezone.localtime(timezone.now())
            fecha_actual = ahora.date()
            hora_actual = ahora.time()
            
            # Obtener TODOS los bloques de horario del docente en el periodo vigente
            bloques_horario = BloqueHorario.objects.filter(
                horario__docente_id=docente_id,
                horario__periodo=periodo_vigente,
                horario__isnull=False  # Solo bloques de horarios regulares
            ).select_related('horario')
            
            bloques_data = []
            
            for bloque in bloques_horario:
                bloque_fecha = bloque.fecha
                bloque_hora_fin = bloque.hora_fin
                
                # Filtrar solo bloques FUTUROS (fecha posterior a hoy o del mismo día con hora posterior a la actual)
                if bloque_fecha > fecha_actual or (bloque_fecha == fecha_actual and bloque_hora_fin > hora_actual):
                    bloques_data.append({
                        "horario_id": bloque.horario.id,
                        "bloque_id": bloque.id,
                        "dia": bloque.horario.dia,
                        "fecha": bloque.fecha.strftime("%Y-%m-%d"),
                        "hora_inicio": bloque.hora_inicio.strftime("%H:%M"),
                        "hora_fin": bloque.hora_fin.strftime("%H:%M"),
                        "lugar": bloque.lugar,
                        "periodo_id": periodo_vigente.id,
                        "periodo_codigo": periodo_vigente.codigo
                    })
            
            return JsonResponse({
                "bloques": bloques_data,
                "periodo_actual": {
                    "codigo": periodo_vigente.codigo,
                    "fecha_inicio": periodo_vigente.fecha_inicio.strftime("%Y-%m-%d"),
                    "fecha_fin": periodo_vigente.fecha_fin.strftime("%Y-%m-%d")
                }
            }, status=200)
        
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def obtener_horarios_docentes(request):
    """Obtiene horarios de docentes del periodo activo"""
    
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol != "Director":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)

        try:
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo del director en el periodo activo
            try:
                director_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                subtipo_director = director_periodo.subtipo_director
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "No está registrado como Director en el periodo activo"
                }, status=400)
            
            # Mapeo de subtipos
            mapeo_subtipos = {
                "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
                "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
                "Director de Humanidades": "Docente de Humanidades",
                "Director de Idiomas": "Docente de Idiomas",
                "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
            }
            
            subtipo_docente_permitido = mapeo_subtipos.get(subtipo_director)

            # Obtener docentes del periodo activo con el subtipo correspondiente
            docentes_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo_activo,
                rol="Docente",
                subtipo_docente=subtipo_docente_permitido
            ).select_related('usuario')

            ahora = timezone.localtime(timezone.now())
            fecha_actual = ahora.date()
            hora_actual = ahora.time()

            resultados = []

            for docente_periodo in docentes_periodo:
                docente = docente_periodo.usuario
                
                try:
                    permiso_docente = PermisoDocente.objects.get(docente=docente)
                    puede_crear_horarios = permiso_docente.puede_crear_horarios
                except PermisoDocente.DoesNotExist:
                    puede_crear_horarios = False

                # Filtrar horarios del periodo activo
                horarios = Horario.objects.filter(
                    docente=docente,
                    periodo=periodo_activo
                )
                horarios_docente = []

                for horario in horarios:
                    if horario.fecha > fecha_actual or (horario.fecha == fecha_actual and horario.hora_fin > hora_actual):
                        try:
                            permiso = PermisoHorario.objects.get(horario=horario)
                            puede_editar = permiso.puede_editar
                            puede_eliminar = permiso.puede_eliminar
                        except ObjectDoesNotExist:
                            puede_editar = False
                            puede_eliminar = False

                        bloques = []
                        for bloque in horario.bloques.all():
                            bloques.append({
                                "id": bloque.id,
                                "fecha": bloque.fecha.strftime("%Y-%m-%d"),
                                "hora_inicio": bloque.hora_inicio.strftime("%H:%M"),
                                "hora_fin": bloque.hora_fin.strftime("%H:%M"),
                                "lugar": bloque.lugar
                            })

                        horarios_docente.append({
                            "id": horario.id,
                            "dia": horario.dia,
                            "fecha": horario.fecha.strftime("%Y-%m-%d"),
                            "hora_inicio": horario.hora_inicio.strftime("%H:%M"),
                            "hora_fin": horario.hora_fin.strftime("%H:%M"),
                            "periodo": horario.periodo.codigo,
                            "puede_editar": puede_editar,
                            "puede_eliminar": puede_eliminar,
                            "bloques": bloques
                        })

                resultados.append({
                    "docente_id": docente.id,
                    "nombre_usuario": docente.nombre_usuario,
                    "correo": docente.correo,
                    "subtipo_docente": docente_periodo.subtipo_docente,
                    "puede_crear_horarios": puede_crear_horarios,
                    "horarios": horarios_docente
                })

            return JsonResponse({
                "docentes_horarios": resultados,
                "periodo_activo": periodo_activo.codigo
            }, status=200)

        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def actualizar_permisos_docente(request):
    """Actualiza permisos de creación de horarios para un docente"""
    
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol != "Director":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            data = json.loads(request.body)
            docente_id = data.get("docente_id")
            puede_crear_horarios = data.get("puede_crear_horarios", False)
            
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo del director en el periodo activo
            try:
                director_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                subtipo_director = director_periodo.subtipo_director
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "No está registrado como Director en el periodo activo"
                }, status=400)
            
            # Verificar que el docente existe y pertenece al periodo activo
            docente = Usuario.objects.get(id=docente_id)
            
            try:
                docente_periodo = UsuarioPeriodo.objects.get(
                    usuario=docente,
                    periodo=periodo_activo,
                    rol="Docente"
                )
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "El docente no está registrado en el periodo activo"
                }, status=400)
            
            # Mapear subtipo de director a subtipo de docente
            mapeo_subtipos = {
                "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
                "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
                "Director de Humanidades": "Docente de Humanidades",
                "Director de Idiomas": "Docente de Idiomas",
                "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
            }
            
            subtipo_docente_permitido = mapeo_subtipos.get(subtipo_director)
            
            # Verificar que el docente pertenece al área del director
            if docente_periodo.subtipo_docente != subtipo_docente_permitido:
                return JsonResponse({"mensaje": "No tiene permisos sobre este docente"}, status=403)
            
            # Crear o actualizar los permisos
            permiso, created = PermisoDocente.objects.get_or_create(
                docente=docente,
                defaults={"puede_crear_horarios": puede_crear_horarios}
            )
            
            if not created:
                permiso.puede_crear_horarios = puede_crear_horarios
                permiso.save()
            
            return JsonResponse({
                "mensaje": "Permisos actualizados correctamente",
                "docente_id": docente_id,
                "puede_crear_horarios": puede_crear_horarios
            }, status=200)
            
        except Usuario.DoesNotExist:
            return JsonResponse({"mensaje": "Docente no encontrado"}, status=404)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def actualizar_permisos_horario(request):
    """Actualiza permisos de edición/eliminación de un horario específico"""
    
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol != "Director":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            puede_editar = data.get("puede_editar", False)
            puede_eliminar = data.get("puede_eliminar", False)
            
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener el horario
            horario = Horario.objects.get(id=horario_id)
            
            # Verificar que el horario pertenece al periodo activo
            if horario.periodo != periodo_activo:
                return JsonResponse({
                    "mensaje": "Este horario no pertenece al periodo activo"
                }, status=400)
            
            # Crear o actualizar los permisos
            permiso, created = PermisoHorario.objects.get_or_create(
                horario=horario,
                defaults={
                    "puede_editar": puede_editar,
                    "puede_eliminar": puede_eliminar
                }
            )
            
            if not created:
                permiso.puede_editar = puede_editar
                permiso.puede_eliminar = puede_eliminar
                permiso.save()
            
            return JsonResponse({
                "mensaje": "Permisos actualizados correctamente",
                "horario_id": horario_id,
                "puede_editar": puede_editar,
                "puede_eliminar": puede_eliminar
            }, status=200)
            
        except ObjectDoesNotExist:
            return JsonResponse({"mensaje": "Horario no encontrado"}, status=404)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def verificar_permisos_horario(request, horario_id):
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol != "Docente":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            # Verificar que el horario pertenezca al docente
            horario = Horario.objects.get(id=horario_id, docente_id=request.user.id)
            
            # Buscar los permisos asociados
            try:
                permiso = PermisoHorario.objects.get(horario=horario)
                return JsonResponse({
                    "puede_editar": permiso.puede_editar,
                    "puede_eliminar": permiso.puede_eliminar
                }, status=200)
            except ObjectDoesNotExist:
                return JsonResponse({
                    "puede_editar": False,
                    "puede_eliminar": False
                }, status=200)
                
        except ObjectDoesNotExist:
            return JsonResponse({"mensaje": "Horario no encontrado"}, status=404)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def verificar_permiso_crear_horarios(request):
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol != "Docente":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            # Buscar los permisos asociados
            try:
                permiso = PermisoDocente.objects.get(docente=request.user)
                return JsonResponse({
                    "puede_crear_horarios": permiso.puede_crear_horarios
                }, status=200)
            except PermisoDocente.DoesNotExist:
                return JsonResponse({
                    "puede_crear_horarios": False
                }, status=200)
                
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def editar_horario(request):
    if request.method == "PUT":
        try:
            if not request.user.is_authenticated or request.user.rol != "Docente":
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            dia = data.get("dia")
            fecha_str = data.get("fecha")
            hora_inicio_str = data.get("hora_inicio")
            hora_fin_str = data.get("hora_fin")
            lugar = data.get("lugar")
            
            if not lugar:
                return JsonResponse({"mensaje": "El lugar de encuentro es obligatorio"}, status=400)
            
            try:
                horario = Horario.objects.get(id=horario_id, docente_id=request.user.id)
            except ObjectDoesNotExist:
                return JsonResponse({"mensaje": "Horario no encontrado"}, status=404)
            
            if Asesoria.objects.filter(bloques_horario__horario=horario).exists():
                return JsonResponse({
                    "mensaje": "No se puede editar el horario porque tiene asesorías registradas. Puedes crear un nuevo horario."
                }, status=400)

            try:
                permiso = PermisoHorario.objects.get(horario=horario)
                puede_editar = permiso.puede_editar
            except ObjectDoesNotExist:
                puede_editar = False
            
            # Sin permiso de edición: solo actualizar el lugar
            if not puede_editar:
                BloqueHorario.objects.filter(horario=horario).update(lugar=lugar)
                return JsonResponse({"mensaje": "Lugar actualizado con éxito"}, status=200)
            
            # Con permiso de edición: validación completa
            dias_validos = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]
            if dia not in dias_validos:
                return JsonResponse({"mensaje": "Día no válido. Debe ser de lunes a viernes."}, status=400)
            
            try:
                fecha = datetime.strptime(fecha_str, "%Y-%m-%d").date()
            except ValueError:
                return JsonResponse({"mensaje": "Formato de fecha inválido. Use YYYY-MM-DD."}, status=400)

            # ── Validación: festivo ───────────────────────────────────────
            festivos = obtener_festivos_colombia(fecha.year)
            if es_festivo(fecha, festivos):
                return JsonResponse({
                    "mensaje": f"La fecha {fecha.strftime('%d/%m/%Y')} es un día festivo en Colombia. No se pueden registrar horarios en días festivos."
                }, status=400)
            # ─────────────────────────────────────────────────────────────
            
            weekday_map = {
                0: 'Lunes',
                1: 'Martes',
                2: 'Miércoles',
                3: 'Jueves',
                4: 'Viernes',
                5: 'Sábado',
                6: 'Domingo'
            }
            dia_semana_python = fecha.weekday()
            dia_esperado = weekday_map[dia_semana_python]
            if dia != dia_esperado:
                return JsonResponse({
                    "mensaje": f"El día seleccionado ({dia}) no coincide con el día de la fecha seleccionada ({dia_esperado})"
                }, status=400)
            
            hora_inicio = datetime.strptime(hora_inicio_str, "%H:%M").time()
            hora_fin = datetime.strptime(hora_fin_str, "%H:%M").time()
            
            hora_min = time(7, 0)
            hora_max = time(20, 0)
            
            if hora_inicio < hora_min or hora_inicio > hora_max:
                return JsonResponse({"mensaje": "La hora de inicio debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_fin < hora_min or hora_fin > hora_max:
                return JsonResponse({"mensaje": "La hora de fin debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_inicio >= hora_fin:
                return JsonResponse({"mensaje": "La hora de inicio debe ser anterior a la hora de fin"}, status=400)
            
            hoy = timezone.localdate()
            ahora = timezone.localtime().time()

            if fecha == hoy:
                if hora_inicio <= ahora:
                    return JsonResponse(
                        {"mensaje": "No puedes editar el horario con una hora de inicio que ya pasó en el día de hoy."},
                        status=400
                    )

            horario.dia = dia
            horario.fecha = fecha
            horario.hora_inicio = hora_inicio
            horario.hora_fin = hora_fin
            horario.save()
            
            bloques_necesarios = []
            current_time = datetime.combine(fecha, hora_inicio)
            end_time = datetime.combine(fecha, hora_fin)
            while current_time < end_time:
                bloques_necesarios.append((
                    fecha,
                    current_time.time(),
                    (current_time + timedelta(minutes=15)).time()
                ))
                current_time += timedelta(minutes=15)

            bloques_existentes = BloqueHorario.objects.filter(horario=horario)
            for bloque in bloques_existentes:
                clave = (bloque.fecha, bloque.hora_inicio, bloque.hora_fin)
                if clave not in bloques_necesarios:
                    tiene_asesorias = bloque.asesorias_relacionadas.filter(
                        estado__in=['Aprobada', 'En curso']
                    ).exists()
                    if not tiene_asesorias:
                        bloque.delete()

            for fecha_b, hi, hf in bloques_necesarios:
                bloque_existente = BloqueHorario.objects.filter(
                    horario=horario,
                    fecha=fecha_b,
                    hora_inicio=hi,
                    hora_fin=hf
                ).first()
                if bloque_existente:
                    if bloque_existente.lugar != lugar:
                        bloque_existente.lugar = lugar
                        bloque_existente.save()
                else:
                    BloqueHorario.objects.create(
                        horario=horario,
                        fecha=fecha_b,
                        hora_inicio=hi,
                        hora_fin=hf,
                        lugar=lugar
                    )
            
            return JsonResponse({"mensaje": "Horario actualizado con éxito"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def eliminar_horario(request):
    if request.method == "DELETE":
        try:
            if not request.user.is_authenticated or request.user.rol != "Docente":
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            
            # Verificar que el horario pertenezca al docente
            try:
                horario = Horario.objects.get(id=horario_id, docente_id=request.user.id)
            except ObjectDoesNotExist:
                return JsonResponse({"mensaje": "Horario no encontrado"}, status=404)
            
            # Bloquear eliminación si existe cualquier asesoría asociada, sin importar el estado
            if Asesoria.objects.filter(bloques_horario__horario=horario).exists():
                return JsonResponse({
                    "mensaje": "No se puede eliminar el horario porque tiene asesorías registradas."
                }, status=400)
            
            # Verificar permisos de eliminación
            try:
                permiso = PermisoHorario.objects.get(horario=horario)
                if not permiso.puede_eliminar:
                    return JsonResponse({"mensaje": "No tiene permiso para eliminar este horario"}, status=403)
            except ObjectDoesNotExist:
                return JsonResponse({"mensaje": "No tiene permiso para eliminar este horario"}, status=403)
            
            # Eliminar horario y sus bloques (la eliminación en cascada se encargará de los bloques)
            horario.delete()
            
            return JsonResponse({"mensaje": "Horario eliminado con éxito"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def listar_usuarios(request):
    """Obtiene todos los usuarios del sistema CON SUS DATOS DEL PERIODO ACTIVO O MÁS RECIENTE"""
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            # Obtener el periodo activo
            periodo_activo = Periodo.objects.filter(activo=True).first()
            
            usuarios = Usuario.objects.all()
            data = []
            
            for usuario in usuarios:
                usuario_data = {
                    "id": usuario.id,
                    "nombre_usuario": usuario.nombre_usuario,
                    "correo": usuario.correo,
                    "is_active": usuario.is_active,
                    "is_staff": usuario.is_staff,
                }
                
                # ⭐ PRIORIDAD 1: Intentar obtener datos del período activo
                if periodo_activo:
                    try:
                        usuario_periodo = UsuarioPeriodo.objects.get(
                            usuario=usuario,
                            periodo=periodo_activo
                        )
                        # Usar ROL y datos del periodo activo
                        usuario_data["rol"] = usuario_periodo.rol
                        usuario_data["subtipo_director"] = usuario_periodo.subtipo_director or ""
                        usuario_data["subtipo_docente"] = usuario_periodo.subtipo_docente or ""
                        usuario_data["semestre"] = usuario_periodo.semestre or ""
                        usuario_data["grupo"] = usuario_periodo.grupo or ""
                    except UsuarioPeriodo.DoesNotExist:
                        # ⭐ PRIORIDAD 2: Si no está en periodo activo, buscar el más reciente
                        periodo_mas_reciente = usuario.periodos.order_by('-fecha_inicio').first()
                        
                        if periodo_mas_reciente:
                            try:
                                usuario_periodo = UsuarioPeriodo.objects.get(
                                    usuario=usuario,
                                    periodo=periodo_mas_reciente
                                )
                                usuario_data["rol"] = usuario_periodo.rol
                                usuario_data["subtipo_director"] = usuario_periodo.subtipo_director or ""
                                usuario_data["subtipo_docente"] = usuario_periodo.subtipo_docente or ""
                                usuario_data["semestre"] = usuario_periodo.semestre or ""
                                usuario_data["grupo"] = usuario_periodo.grupo or ""
                            except UsuarioPeriodo.DoesNotExist:
                                # ⭐ PRIORIDAD 3: Usar datos del modelo Usuario
                                usuario_data["rol"] = usuario.rol
                                usuario_data["subtipo_director"] = usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else ""
                                usuario_data["subtipo_docente"] = usuario.subtipo_docente if hasattr(usuario, 'subtipo_docente') else ""
                                usuario_data["semestre"] = usuario.semestre or ""
                                usuario_data["grupo"] = usuario.grupo or ""
                        else:
                            # ⭐ PRIORIDAD 3: Usar datos del modelo Usuario
                            usuario_data["rol"] = usuario.rol
                            usuario_data["subtipo_director"] = usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else ""
                            usuario_data["subtipo_docente"] = usuario.subtipo_docente if hasattr(usuario, 'subtipo_docente') else ""
                            usuario_data["semestre"] = usuario.semestre or ""
                            usuario_data["grupo"] = usuario.grupo or ""
                else:
                    # ⭐ Si no hay periodo activo, buscar el período más reciente del usuario
                    periodo_mas_reciente = usuario.periodos.order_by('-fecha_inicio').first()
                    
                    if periodo_mas_reciente:
                        try:
                            usuario_periodo = UsuarioPeriodo.objects.get(
                                usuario=usuario,
                                periodo=periodo_mas_reciente
                            )
                            usuario_data["rol"] = usuario_periodo.rol
                            usuario_data["subtipo_director"] = usuario_periodo.subtipo_director or ""
                            usuario_data["subtipo_docente"] = usuario_periodo.subtipo_docente or ""
                            usuario_data["semestre"] = usuario_periodo.semestre or ""
                            usuario_data["grupo"] = usuario_periodo.grupo or ""
                        except UsuarioPeriodo.DoesNotExist:
                            # Usar campos del modelo Usuario
                            usuario_data["rol"] = usuario.rol
                            usuario_data["subtipo_director"] = usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else ""
                            usuario_data["subtipo_docente"] = usuario.subtipo_docente if hasattr(usuario, 'subtipo_docente') else ""
                            usuario_data["semestre"] = usuario.semestre or ""
                            usuario_data["grupo"] = usuario.grupo or ""
                    else:
                        # Si no tiene períodos, usar campos del modelo Usuario
                        usuario_data["rol"] = usuario.rol
                        usuario_data["subtipo_director"] = usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else ""
                        usuario_data["subtipo_docente"] = usuario.subtipo_docente if hasattr(usuario, 'subtipo_docente') else ""
                        usuario_data["semestre"] = usuario.semestre or ""
                        usuario_data["grupo"] = usuario.grupo or ""
                
                data.append(usuario_data)
            
            return JsonResponse(data, safe=False)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def crear_usuario(request):
    """Crea un nuevo usuario y envía la contraseña por correo - CON SOPORTE DE PERIODOS"""
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
       
        try:
            data = json.loads(request.body)
           
            if "correo" not in data:
                return JsonResponse({"mensaje": "El correo es requerido"}, status=400)
            
            if "nombre_usuario" not in data:
                return JsonResponse({"mensaje": "El nombre es requerido"}, status=400)
           
            correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
            if not correo_valido:
                return JsonResponse({
                    "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                }, status=400)
           
            if Usuario.objects.filter(correo=data["correo"]).exists():
                return JsonResponse({"mensaje": "Ya existe un usuario con este correo"}, status=400)
            
            if data.get("rol") == "Director":
                if not data.get("subtipo_director"):
                    return JsonResponse({"mensaje": "El tipo de director es requerido"}, status=400)
                
                # Obtener periodo activo antes de la validación (ya se obtiene más abajo, pero lo necesitamos aquí)
                periodo_para_validar = obtener_periodo_activo()
                if periodo_para_validar:
                    director_existente = UsuarioPeriodo.objects.filter(
                        periodo=periodo_para_validar,
                        rol="Director",
                        subtipo_director=data.get("subtipo_director"),
                        usuario__is_active=True  # Solo si está habilitado
                    ).select_related('usuario').first()
                    
                    if director_existente:
                        return JsonResponse({
                            "mensaje": f"Ya existe un director activo de '{data.get('subtipo_director')}' en el periodo {periodo_para_validar.codigo}"
                        }, status=400)
            
            if data.get("rol") == "Docente" and not data.get("subtipo_docente"):
                return JsonResponse({"mensaje": "El tipo de docente es requerido"}, status=400)
           
            # OBTENER PERIODO ACTIVO
            periodo = obtener_periodo_activo()
            if not periodo:
                return JsonResponse({"mensaje": "No hay un periodo activo disponible"}, status=400)
            
            contraseña = generar_contraseña()
            es_superusuario = data.get("rol") in ["Administrador", "Director"]
            
            nuevo_usuario = Usuario(
                nombre_usuario=data["nombre_usuario"],
                correo=data["correo"],
                rol=data.get("rol", "Estudiante"),  # ⭐ Mantener en Usuario como "último rol"
                subtipo_director=data.get("subtipo_director", ""),
                subtipo_docente=data.get("subtipo_docente", ""),
                is_active=data.get("is_active", True),
                is_staff=es_superusuario,
                is_superuser=es_superusuario
            )
            
            # DATOS ESPECÍFICOS POR ROL - SE GUARDAN EN EL MODELO BASE SOLO PARA COMPATIBILIDAD
            if data.get("rol") == "Estudiante" or data.get("rol") is None:
                nuevo_usuario.semestre = data.get("semestre", "")
                nuevo_usuario.grupo = data.get("grupo", "")
                
            nuevo_usuario.set_password(contraseña)
            nuevo_usuario.save()
            
            # ASOCIAR AL PERIODO ACTIVO Y CREAR UsuarioPeriodo con ROL
            nuevo_usuario.periodos.add(periodo)
            
            # ⭐ ACTUALIZAR UsuarioPeriodo con el ROL y datos específicos
            datos_periodo = {'rol': data.get("rol", "Estudiante")}  # ⭐ Incluir ROL
            
            if nuevo_usuario.rol == "Estudiante":
                datos_periodo['semestre'] = data.get("semestre", "")
                datos_periodo['grupo'] = data.get("grupo", "")
            elif nuevo_usuario.rol == "Docente":
                datos_periodo['subtipo_docente'] = data.get("subtipo_docente", "")
            elif nuevo_usuario.rol == "Director":
                datos_periodo['subtipo_director'] = data.get("subtipo_director", "")
            
            nuevo_usuario.actualizar_datos_periodo(
                periodo=periodo,
                **datos_periodo
            )
            # Determinar subtipo según rol
            subtipo = ""
            if nuevo_usuario.rol == "Director" and nuevo_usuario.subtipo_director:
                subtipo = nuevo_usuario.subtipo_director
            elif nuevo_usuario.rol == "Docente" and nuevo_usuario.subtipo_docente:
                subtipo = nuevo_usuario.subtipo_docente

            # Contexto para la plantilla
            context = {
                'nombre_usuario': nuevo_usuario.nombre_usuario,
                'correo':         data["correo"],
                'contraseña':     contraseña,
                'rol':            nuevo_usuario.rol,
                'subtipo':        subtipo,
                'semestre':       nuevo_usuario.semestre if nuevo_usuario.rol == "Estudiante" else None,
                'grupo':          nuevo_usuario.grupo    if nuevo_usuario.rol == "Estudiante" else None,
                'periodo':        periodo.codigo,
            }

            html_content = render_to_string('emails/crear_usuario.html', context)

            try:
                msg = EmailMultiAlternatives(
                    subject="Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
                    body="",
                    from_email="academicadvisingcesmag@gmail.com",
                    to=[data["correo"]],
                )
                msg.attach_alternative(html_content, "text/html")

                # Adjuntar logos inline
                logo_paths = {
                    'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                    'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                }
                for cid, path in logo_paths.items():
                    with open(path, 'rb') as f:
                        img = MIMEImage(f.read())
                        img.add_header('Content-ID', f'<{cid}>')
                        img.add_header('Content-Disposition', 'inline',
                                    filename=os.path.basename(path))
                        msg.attach(img)

                msg.send(fail_silently=False)
    
                correo_enviado = True
            except Exception as e:
                nuevo_usuario.delete()
                return JsonResponse({
                    "mensaje": f"Error al enviar el correo de contraseña: {str(e)}. Usuario no creado."
                }, status=500)
           
            return JsonResponse({
                "mensaje": "Usuario creado exitosamente. Contraseña enviada por correo.",
                "id": nuevo_usuario.id,
                "periodo": periodo.codigo,
                "correo_verificado": True
            }, status=201)
           
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
   
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_usuario(request, usuario_id):
    """Obtiene, actualiza o elimina un usuario específico - CON VALIDACIÓN DE PERIODO ACTIVO"""
    if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    try:
        usuario = Usuario.objects.get(id=usuario_id)
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Usuario no encontrado"}, status=404)
    
    # ──────────────────────────────────────────────
    # HELPER: enviar correo HTML con logos inline
    # ──────────────────────────────────────────────
    def enviar_correo_cancelacion(template_name, subject, context, destinatario):
        try:
            html_content = render_to_string(f'emails/{template_name}', context)
            msg = EmailMultiAlternatives(
                subject=subject,
                body="",
                from_email="academicadvisingcesmag@gmail.com",
                to=[destinatario],
            )
            msg.attach_alternative(html_content, "text/html")
            logo_paths = {
                'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
            }
            for cid, path in logo_paths.items():
                with open(path, 'rb') as f:
                    img = MIMEImage(f.read())
                    img.add_header('Content-ID', f'<{cid}>')
                    img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                    msg.attach(img)
            msg.send(fail_silently=False)
        except Exception as e:
            print(f"Error al enviar correo de notificación a {destinatario}: {e}")

    # ──────────────────────────────────────────────
    # HELPER: construir contexto de asesoría
    # Extrae fecha/hora del BloqueHorario principal,
    # ya que Asesoria no tiene esos campos directamente.
    # ──────────────────────────────────────────────
    def build_context_asesoria(asesoria, nombre_docente, nombre_estudiante, correo_estudiante):
        # Obtener TODOS los bloques de la asesoría, ordenados por hora
        bloques = asesoria.bloques_asesoria.select_related('bloque_horario').order_by(
            'bloque_horario__fecha', 'bloque_horario__hora_inicio'
        )
        lista_bloques = [
            {
                'fecha':       _formatear_fecha_es(b.bloque_horario.fecha),
                'hora_inicio': _formatear_hora_12h(b.bloque_horario.hora_inicio),
                'hora_fin':    _formatear_hora_12h(b.bloque_horario.hora_fin),
                'lugar':       b.bloque_horario.lugar,
            }
            for b in bloques
        ]
        return {
            'nombre_docente':    nombre_docente,
            'nombre_estudiante': nombre_estudiante,
            'correo_estudiante': correo_estudiante,
            'bloques':           lista_bloques,
            'asignatura':        asesoria.asignatura.nombre,
        }

    # ──────────────────────────────────────────────
    # GET
    # ──────────────────────────────────────────────
    if request.method == "GET":
        data = {
            "id": usuario.id,
            "nombre_usuario": usuario.nombre_usuario,
            "correo": usuario.correo,
            "password": usuario.password,
            "rol": usuario.rol,
            "subtipo_director": usuario.subtipo_director if hasattr(usuario, 'subtipo_director') else "",
            "subtipo_docente": usuario.subtipo_docente if hasattr(usuario, 'subtipo_docente') else "",
            "is_active": usuario.is_active,
            "is_staff": usuario.is_staff,
            "periodos": [
                {
                    "id": p.id,
                    "codigo": p.codigo,
                    "activo": p.activo,
                    "fecha_inicio": p.fecha_inicio.isoformat(),
                    "fecha_fin": p.fecha_fin.isoformat()
                }
                for p in usuario.periodos.all().order_by('-fecha_inicio')
            ],
            "periodo_actual": None,
            "periodos_historicos": []
        }

        periodo_actual = usuario.get_periodo_actual()
        if periodo_actual:
            data["periodo_actual"] = {
                "id": periodo_actual.periodo.id,
                "codigo": periodo_actual.periodo.codigo,
                "fecha_inicio": periodo_actual.periodo.fecha_inicio.isoformat(),
                "fecha_fin": periodo_actual.periodo.fecha_fin.isoformat()
            }

        periodos_historicos = usuario.get_periodos_historicos()
        data["periodos_historicos"] = [
            {
                "id": p.periodo.id,
                "codigo": p.periodo.codigo,
                "fecha_inicio": p.periodo.fecha_inicio.isoformat(),
                "fecha_fin": p.periodo.fecha_fin.isoformat()
            }
            for p in periodos_historicos
        ]

        if usuario.rol == "Estudiante":
            data["semestre"] = usuario.semestre
            data["grupo"] = usuario.grupo

        return JsonResponse(data)

    # ──────────────────────────────────────────────
    # PUT
    # ──────────────────────────────────────────────
    elif request.method == "PUT":
        try:
            data = json.loads(request.body)

            periodo_activo = obtener_periodo_activo()

            old_rol = usuario.rol
            old_subtipo_docente = usuario.subtipo_docente if usuario.rol == "Docente" else None
            old_semestre = usuario.semestre if usuario.rol == "Estudiante" else None

            eliminar_relaciones_docente = False

            if "nombre_usuario" in data:
                usuario.nombre_usuario = data["nombre_usuario"]

            if "correo" in data:
                correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
                if not correo_valido:
                    return JsonResponse({
                        "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                    }, status=400)
                if Usuario.objects.filter(correo=data["correo"]).exclude(id=usuario_id).exists():
                    return JsonResponse({"mensaje": "El correo ya está en uso por otro usuario"}, status=400)
                usuario.correo = data["correo"]

            if "rol" in data:
                new_rol = data["rol"]
                if new_rol not in dict(Usuario.ROLES):
                    return JsonResponse({"mensaje": f"Rol no válido. Opciones: {', '.join(dict(Usuario.ROLES).keys())}"}, status=400)

                rol_cambio = old_rol != new_rol

                if rol_cambio:
                    if old_rol == "Director":
                        usuario.subtipo_director = ""
                    elif old_rol == "Docente":
                        eliminar_relaciones_docente = True
                        usuario.subtipo_docente = ""
                    elif old_rol == "Estudiante":
                        usuario.semestre = ""
                        usuario.grupo = ""

                if new_rol == "Director" and "subtipo_director" in data:
                    if periodo_activo:
                        director_existente = UsuarioPeriodo.objects.filter(
                            periodo=periodo_activo,
                            rol="Director",
                            subtipo_director=data["subtipo_director"],
                            usuario__is_active=True
                        ).exclude(usuario_id=usuario_id).select_related('usuario').first()

                        if director_existente:
                            return JsonResponse({
                                "mensaje": f"Ya existe un director activo de '{data['subtipo_director']}' en el periodo {periodo_activo.codigo}"
                            }, status=400)

                    usuario.rol = new_rol
                    usuario.subtipo_director = data["subtipo_director"]
                    usuario.is_staff = True
                    usuario.is_superuser = True
                    if periodo_activo:
                        usuario.actualizar_datos_periodo(
                            periodo=periodo_activo,
                            rol=new_rol,
                            subtipo_director=data["subtipo_director"],
                            subtipo_docente="",
                            semestre="",
                            grupo=""
                        )

                elif new_rol == "Docente" and "subtipo_docente" in data:
                    if not rol_cambio and old_subtipo_docente != data["subtipo_docente"]:
                        eliminar_relaciones_docente = True

                    usuario.rol = new_rol
                    usuario.subtipo_docente = data["subtipo_docente"]
                    usuario.is_staff = False
                    usuario.is_superuser = False
                    if periodo_activo:
                        usuario.actualizar_datos_periodo(
                            periodo=periodo_activo,
                            rol=new_rol,
                            subtipo_docente=data["subtipo_docente"],
                            subtipo_director="",
                            semestre="",
                            grupo=""
                        )

                elif new_rol == "Estudiante":
                    usuario.rol = new_rol
                    usuario.is_staff = False
                    usuario.is_superuser = False
                    if "semestre" in data:
                        usuario.semestre = data["semestre"]
                    if "grupo" in data:
                        usuario.grupo = data["grupo"]
                    if periodo_activo:
                        usuario.actualizar_datos_periodo(
                            periodo=periodo_activo,
                            rol=new_rol,
                            semestre=data.get("semestre", usuario.semestre),
                            grupo=data.get("grupo", usuario.grupo),
                            subtipo_director="",
                            subtipo_docente=""
                        )

                else:
                    usuario.rol = new_rol
                    usuario.is_staff = True if new_rol == "Administrador" else False
                    usuario.is_superuser = True if new_rol == "Administrador" else False
                    if periodo_activo:
                        usuario.actualizar_datos_periodo(
                            periodo=periodo_activo,
                            rol=new_rol,
                            subtipo_director="",
                            subtipo_docente="",
                            semestre="",
                            grupo=""
                        )

            elif usuario.rol == "Director" and "subtipo_director" in data:
                if periodo_activo:
                    director_existente = UsuarioPeriodo.objects.filter(
                        periodo=periodo_activo,
                        rol="Director",
                        subtipo_director=data["subtipo_director"],
                        usuario__is_active=True
                    ).exclude(usuario_id=usuario_id).select_related('usuario').first()

                    if director_existente:
                        return JsonResponse({
                            "mensaje": f"Ya existe un director activo de '{data['subtipo_director']}' en el periodo {periodo_activo.codigo}"
                        }, status=400)

                usuario.subtipo_director = data["subtipo_director"]
                if periodo_activo:
                    usuario.actualizar_datos_periodo(
                        periodo=periodo_activo,
                        subtipo_director=data["subtipo_director"]
                    )

            elif usuario.rol == "Docente" and "subtipo_docente" in data:
                if old_subtipo_docente != data["subtipo_docente"]:
                    eliminar_relaciones_docente = True
                usuario.subtipo_docente = data["subtipo_docente"]
                if periodo_activo:
                    usuario.actualizar_datos_periodo(
                        periodo=periodo_activo,
                        subtipo_docente=data["subtipo_docente"]
                    )

            elif usuario.rol == "Estudiante":
                if "semestre" in data or "grupo" in data:
                    usuario.semestre = data.get("semestre", usuario.semestre)
                    usuario.grupo = data.get("grupo", usuario.grupo)
                    if periodo_activo:
                        usuario.actualizar_datos_periodo(
                            periodo=periodo_activo,
                            semestre=usuario.semestre,
                            grupo=usuario.grupo
                        )

            if "is_active" in data:
                usuario.is_active = data["is_active"]

            if "password" in data and data["password"]:
                usuario.set_password(data["password"])

            if eliminar_relaciones_docente:
                areas_asignadas = usuario.areas_asignadas.all()
                for area in areas_asignadas:
                    area.docentes.remove(usuario)
                    if area.docentes.count() == 0:
                        area.asignaturas.all().delete()
                        area.delete()

                asignaturas_asignadas = usuario.asignaturas_dictadas.filter(usar_docentes_area=False)
                for asignatura in asignaturas_asignadas:
                    asignatura.docentes.remove(usuario)
                    if asignatura.docentes.count() == 0:
                        asignatura.delete()

            usuario.save()

            # ── Cancelar asesorías si cambió rol o semestre del estudiante ──
            if (old_rol == "Estudiante" and usuario.rol != "Estudiante") or \
               (usuario.rol == "Estudiante" and "semestre" in data and old_semestre != data["semestre"]):

                asesorias = Asesoria.objects.filter(
                    estudiante=usuario
                ).select_related(
                    'docente', 'bloque_horario', 'asignatura'
                ).exclude(estado='Cancelada')

                for asesoria in asesorias:
                    context = build_context_asesoria(
                        asesoria=asesoria,
                        nombre_docente=asesoria.docente.nombre_usuario,
                        nombre_estudiante=usuario.nombre_usuario,
                        correo_estudiante=usuario.correo,
                    )
                    enviar_correo_cancelacion(
                        template_name='detalle_usuario1.html',
                        subject='Asesoría cancelada por cambio de estado del estudiante',
                        context=context,
                        destinatario=asesoria.docente.correo,
                    )

                asesorias.update(estado='Cancelada')

            mensaje_ok = (
                f"Usuario actualizado exitosamente en el periodo {periodo_activo.codigo}"
                if periodo_activo
                else "Usuario actualizado exitosamente"
            )
            return JsonResponse({"mensaje": mensaje_ok})

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    # ──────────────────────────────────────────────
    # DELETE
    # ──────────────────────────────────────────────
    elif request.method == "DELETE":
        try:
            periodo_id = request.GET.get('periodo_id', None)

            if periodo_id:
                try:
                    periodo = Periodo.objects.get(id=periodo_id)

                    if not usuario.periodos.filter(id=periodo_id).exists():
                        return JsonResponse({
                            "mensaje": f"El usuario no está asociado al período {periodo.codigo}"
                        }, status=400)

                    UsuarioPeriodo.objects.filter(usuario=usuario, periodo=periodo).delete()
                    usuario.periodos.remove(periodo)

                    periodo_mas_reciente = usuario.periodos.order_by('-fecha_inicio').first()

                    if periodo_mas_reciente:
                        try:
                            usuario_periodo = UsuarioPeriodo.objects.get(
                                usuario=usuario,
                                periodo=periodo_mas_reciente
                            )
                            usuario.rol = usuario_periodo.rol
                            usuario.subtipo_director = ""
                            usuario.subtipo_docente = ""
                            usuario.semestre = ""
                            usuario.grupo = ""

                            if usuario_periodo.rol == "Director":
                                usuario.subtipo_director = usuario_periodo.subtipo_director or ""
                                usuario.is_staff = True
                                usuario.is_superuser = True
                            elif usuario_periodo.rol == "Docente":
                                usuario.subtipo_docente = usuario_periodo.subtipo_docente or ""
                                usuario.is_staff = False
                                usuario.is_superuser = False
                            elif usuario_periodo.rol == "Estudiante":
                                usuario.semestre = usuario_periodo.semestre or ""
                                usuario.grupo = usuario_periodo.grupo or ""
                                usuario.is_staff = False
                                usuario.is_superuser = False
                            elif usuario_periodo.rol == "Administrador":
                                usuario.is_staff = True
                                usuario.is_superuser = True

                            usuario.save()
                            return JsonResponse({
                                "mensaje": f"Usuario removido del período {periodo.codigo}. Datos actualizados con el período {periodo_mas_reciente.codigo}"
                            })

                        except UsuarioPeriodo.DoesNotExist:
                            usuario.save()
                            return JsonResponse({
                                "mensaje": f"Usuario removido del período {periodo.codigo}"
                            })
                    else:
                        usuario.subtipo_director = ""
                        usuario.subtipo_docente = ""
                        usuario.semestre = ""
                        usuario.grupo = ""
                        usuario.save()
                        return JsonResponse({
                            "mensaje": f"Usuario removido del período {periodo.codigo}. El usuario no tiene más períodos asociados."
                        })

                except Periodo.DoesNotExist:
                    return JsonResponse({"mensaje": "Período no encontrado"}, status=404)

            else:
                # ── Desactivar usuario (soft delete) ──

                # Validaciones especiales para Administrador
                if usuario.rol == "Administrador":
                    if usuario.id == request.user.id:
                        return JsonResponse(
                            {"mensaje": "No puedes desactivar tu propia cuenta."},
                            status=400,
                        )
                    admins_activos = Usuario.objects.filter(rol="Administrador", is_active=True).count()
                    if admins_activos <= 1:
                        return JsonResponse(
                            {"mensaje": "Debe existir al menos un administrador activo. No es posible desactivar al único administrador."},
                            status=400,
                        )

                # Bloquear si tiene asesorías activas
                if usuario.rol == "Estudiante":
                    asesorias_activas = Asesoria.objects.filter(
                        estudiante=usuario, estado__in=['Aprobada', 'En curso']
                    )
                elif usuario.rol == "Docente":
                    asesorias_activas = Asesoria.objects.filter(
                        docente=usuario, estado__in=['Aprobada', 'En curso']
                    )
                else:
                    asesorias_activas = Asesoria.objects.none()

                if asesorias_activas.exists():
                    return JsonResponse(
                        {"mensaje": "No se puede eliminar el usuario porque tiene asesorías activas (Aprobada o En curso). Finalice o cancele esas asesorías primero."},
                        status=400,
                    )

                # Limpiar relaciones M2M si es docente (sin eliminar áreas ni asignaturas)
                if usuario.rol == "Docente":
                    for area in usuario.areas_asignadas.all():
                        area.docentes.remove(usuario)
                    for asignatura in usuario.asignaturas_dictadas.filter(usar_docentes_area=False):
                        asignatura.docentes.remove(usuario)

                usuario.is_active = False
                usuario.save()
                return JsonResponse({"mensaje": "Usuario desactivado exitosamente. Su historial de asesorías se conserva."})

        except Exception as e:
            return JsonResponse({"mensaje": f"Error al eliminar: {str(e)}"}, status=500)

@csrf_exempt
def obtener_perfil_usuario(request):
    """Obtiene los detalles del perfil del usuario autenticado"""
    if request.method == "GET":
        if not request.user.is_authenticated:
            return JsonResponse({"mensaje": "No autorizado"}, status=401)
        
        try:
            usuario = request.user
            last_login = usuario.last_login
            if last_login:
                last_login = timezone.localtime(last_login).strftime("%Y-%m-%d %H:%M:%S")
            
            data = {
                "nombre_usuario": usuario.nombre_usuario,
                "correo": usuario.correo,
                "rol": usuario.rol,
                "last_login": last_login,
                "is_active": usuario.is_active,
            }
            
            if usuario.rol == "Estudiante":
                data["semestre"] = usuario.semestre
                data["grupo"] = usuario.grupo
            elif usuario.rol == "Director":
                data["subtipo_director"] = usuario.subtipo_director
            elif usuario.rol == "Docente":
                data["subtipo_docente"] = usuario.subtipo_docente
                
            
            return JsonResponse(data)
        
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def cambiar_contraseña(request):
    """Permite al usuario cambiar su contraseña actual"""
    if request.method == "POST":
        if not request.user.is_authenticated:
            return JsonResponse({"mensaje": "No autorizado"}, status=401)
        
        try:
            data = json.loads(request.body)
            contraseña_actual = data.get("contraseña_actual")
            nueva_contraseña = data.get("nueva_contraseña")
            
            # Validar que se envíen los campos requeridos
            if not contraseña_actual or not nueva_contraseña:
                return JsonResponse({"mensaje": "La contraseña actual y la nueva contraseña son requeridas"}, status=400)
            
            # Verificar que la contraseña actual sea correcta
            usuario = request.user
            if not usuario.check_password(contraseña_actual):
                return JsonResponse({"mensaje": "La contraseña actual es incorrecta"}, status=400)
            
            # Validar complejidad de la nueva contraseña
            if len(nueva_contraseña) < 8:
                return JsonResponse({"mensaje": "La nueva contraseña debe tener al menos 8 caracteres"}, status=400)
            
            # Verificar que la nueva contraseña contenga al menos una letra mayúscula,
            # una minúscula y un número
            if not any(c.isupper() for c in nueva_contraseña):
                return JsonResponse({"mensaje": "La nueva contraseña debe contener al menos una letra mayúscula"}, status=400)
            
            if not any(c.islower() for c in nueva_contraseña):
                return JsonResponse({"mensaje": "La nueva contraseña debe contener al menos una letra minúscula"}, status=400)
                
            if not any(c.isdigit() for c in nueva_contraseña):
                return JsonResponse({"mensaje": "La nueva contraseña debe contener al menos un número"}, status=400)
            
            # Cambiar la contraseña
            usuario.set_password(nueva_contraseña)
            usuario.save()
            
            # Actualizar la sesión para que el usuario no tenga que iniciar sesión nuevamente
            from django.contrib.auth import update_session_auth_hash
            update_session_auth_hash(request, usuario)
            
            return JsonResponse({"mensaje": "Contraseña actualizada exitosamente"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def crear_estudiante(request):
    """Crea un nuevo usuario con rol Estudiante - CON SOPORTE COMPLETO DE PERIODOS"""
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
       
        try:
            data = json.loads(request.body)
           
            # Validar campos requeridos
            if "correo" not in data:
                return JsonResponse({"mensaje": "El correo es requerido"}, status=400)
            
            if "nombre_usuario" not in data:
                return JsonResponse({"mensaje": "El nombre es requerido"}, status=400)
           
            # VALIDACIÓN: Verificar que el correo sea válido
            # Asumiendo que tienes una función validar_correo_completo
            # Si no la tienes, puedes comentar estas líneas
            try:
                from .utils import validar_correo_completo
                correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
                if not correo_valido:
                    return JsonResponse({
                        "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                    }, status=400)
            except ImportError:
                # Si no existe la función, solo validar formato básico
                if "@" not in data["correo"]:
                    return JsonResponse({
                        "mensaje": "Correo electrónico inválido"
                    }, status=400)
           
            # Verificar si ya existe un usuario con el mismo correo
            if Usuario.objects.filter(correo=data["correo"]).exists():
                return JsonResponse({"mensaje": "Ya existe un usuario con este correo , por favor contactar con el Administrador"}, status=400)
            
            # === VALIDAR PERIODO ACTIVO ===
            periodo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Permitir especificar periodo_id (solo para Administrador)
            periodo_id = data.get('periodo_id')
            if periodo_id and request.user.rol == "Administrador":
                try:
                    periodo = Periodo.objects.get(id=periodo_id)
                except Periodo.DoesNotExist:
                    return JsonResponse({"mensaje": "El periodo especificado no existe"}, status=400)
           
            # Validar campos requeridos para estudiante
            if "semestre" not in data or not data["semestre"]:
                return JsonResponse({"mensaje": "El semestre es requerido para estudiantes"}, status=400)
            
            # Generar contraseña aleatoria
            try:
                from .utils import generar_contraseña
                contraseña = generar_contraseña()
            except ImportError:
                # Generar contraseña simple si no existe la función
                import random
                import string
                contraseña = ''.join(random.choices(string.ascii_letters + string.digits, k=10))
           
            # Crear el nuevo usuario (sin asignar semestre/grupo en el modelo Usuario)
            nuevo_estudiante = Usuario(
                nombre_usuario=data["nombre_usuario"],
                correo=data["correo"],
                rol="Estudiante",
                # CAMPOS DEPRECADOS - Se actualizan para compatibilidad
                semestre=data.get("semestre"),
                grupo=data.get("grupo", "")
            )
            nuevo_estudiante.set_password(contraseña)
            nuevo_estudiante.save()
            
            # IMPORTANTE: Crear el registro en UsuarioPeriodo con los datos del estudiante
            try:
                usuario_periodo = UsuarioPeriodo.objects.create(
                    usuario=nuevo_estudiante,
                    periodo=periodo,
                    rol="Estudiante",
                    semestre=data.get("semestre"),
                    grupo=data.get("grupo", ""),
                    activo=True
                )
            except Exception as e:
                # Si falla la creación del UsuarioPeriodo, eliminar el usuario
                nuevo_estudiante.delete()
                return JsonResponse({
                    "mensaje": f"Error al asociar el estudiante al periodo: {str(e)}"
                }, status=500)
           
            context = {
                'nombre_usuario': nuevo_estudiante.nombre_usuario,
                'correo':         data["correo"],
                'contraseña':     contraseña,
                'semestre':       usuario_periodo.semestre,
                'grupo':          usuario_periodo.grupo or 'No asignado',
                'periodo':        periodo.codigo,
            }

            html_content = render_to_string('emails/crear_estudiante.html', context)

            try:
                msg = EmailMultiAlternatives(
                    subject="Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
                    body="",
                    from_email="academicadvisingcesmag@gmail.com",
                    to=[data["correo"]],
                )
                msg.attach_alternative(html_content, "text/html")

                logo_paths = {
                    'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                    'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                }
                for cid, path in logo_paths.items():
                    with open(path, 'rb') as f:
                        img = MIMEImage(f.read())
                        img.add_header('Content-ID', f'<{cid}>')
                        img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                        msg.attach(img)

                msg.send(fail_silently=False)

            except Exception as e:
                nuevo_estudiante.delete()
                return JsonResponse({
                    "mensaje": f"Error al enviar el correo de contraseña: {str(e)}. Estudiante no creado."
                }, status=500)
           
            return JsonResponse({
                "mensaje": "Estudiante creado exitosamente. Contraseña enviada por correo.",
                "id": nuevo_estudiante.id,
                "periodo": periodo.codigo,
                "correo_verificado": True
            }, status=201)
           
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
   
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def listar_estudiantes(request):
    """Obtiene todos los usuarios con rol Estudiante del PERIODO ACTIVO"""
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            # Validar que exista periodo activo
            periodo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener estudiantes activos del periodo activo usando UsuarioPeriodo
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo,
                usuario__rol="Estudiante",
                usuario__is_active=True,
                activo=True
            ).select_related('usuario')
            
            data = []
            for up in usuarios_periodo:
                estudiante = up.usuario
                data.append({
                    "id": estudiante.id,
                    "nombre_usuario": estudiante.nombre_usuario,
                    "correo": estudiante.correo,
                    "rol": estudiante.rol,
                    "semestre": up.semestre,  # Desde UsuarioPeriodo
                    "grupo": up.grupo,        # Desde UsuarioPeriodo
                    "is_active": estudiante.is_active,
                    "periodo": periodo.codigo
                })
            
            return JsonResponse(data, safe=False)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_estudiante(request, estudiante_id):
    """Obtiene, actualiza o elimina un usuario con rol Estudiante DEL PERIODO ACTIVO"""
    if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    # Validar que exista periodo activo
    periodo, error_response = validar_periodo_activo()
    if error_response:
        return error_response
    
    try:
        # Verificar que exista el estudiante
        estudiante = Usuario.objects.get(id=estudiante_id, rol="Estudiante")
        
        # Verificar que el estudiante esté en el periodo activo
        try:
            usuario_periodo = UsuarioPeriodo.objects.get(
                usuario=estudiante,
                periodo=periodo
            )
        except UsuarioPeriodo.DoesNotExist:
            return JsonResponse({
                "mensaje": "El estudiante no está registrado en el periodo activo actual"
            }, status=404)
            
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Estudiante no encontrado"}, status=404)
    
    # GET: Obtener detalle de un estudiante
    if request.method == "GET":
        data = {
            "id": estudiante.id,
            "nombre_usuario": estudiante.nombre_usuario,
            "correo": estudiante.correo,
            "rol": estudiante.rol,
            "semestre": usuario_periodo.semestre,
            "grupo": usuario_periodo.grupo,
            "is_active": estudiante.is_active,
            "periodo": periodo.codigo
        }
        return JsonResponse(data)
    
    # PUT: Actualizar un estudiante
    elif request.method == "PUT":
        try:
            data = json.loads(request.body)
            
            # Actualizar datos básicos del usuario
            if "nombre_usuario" in data:
                estudiante.nombre_usuario = data["nombre_usuario"]
                
            if "correo" in data:
                # Validación de correo
                try:
                    from .utils import validar_correo_completo
                    correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
                    if not correo_valido:
                        return JsonResponse({
                            "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                        }, status=400)
                except ImportError:
                    if "@" not in data["correo"]:
                        return JsonResponse({
                            "mensaje": "Correo electrónico inválido"
                        }, status=400)
                
                # Verificar si el nuevo correo ya existe
                if Usuario.objects.filter(correo=data["correo"]).exclude(id=estudiante_id).exists():
                    return JsonResponse({"mensaje": "El correo ya está en uso por otro usuario"}, status=400)
                estudiante.correo = data["correo"]
            
            # No permitir cambio de rol
            if "rol" in data and data["rol"] != "Estudiante":
                return JsonResponse({"mensaje": "No se permite cambiar el rol de un Estudiante"}, status=400)
            
            if "is_active" in data:
                estudiante.is_active = data["is_active"]
            
            if "password" in data and data["password"]:
                estudiante.set_password(data["password"])
            
            estudiante.save()
            
            # Actualizar datos del periodo (semestre, grupo)
            if "semestre" in data:
                estudiante.semestre = data["semestre"]
                usuario_periodo.semestre = data["semestre"]
                
            if "grupo" in data:
                estudiante.grupo = data["grupo"]
                usuario_periodo.grupo = data["grupo"]
            estudiante.save()
            usuario_periodo.save()
            
            return JsonResponse({"mensaje": "Estudiante actualizado exitosamente"})
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # DELETE: Eliminar un estudiante del periodo activo
    elif request.method == "DELETE":
        try:
            # Eliminar la relación en UsuarioPeriodo
            UsuarioPeriodo.objects.filter(
                usuario=estudiante,
                periodo=periodo
            ).delete()
            
            # Remover el período de la relación many-to-many
            estudiante.periodos.remove(periodo)
            
            # ⭐ ACTUALIZAR MODELO USUARIO CON DATOS DEL PERIODO MÁS RECIENTE
            # Obtener el período más reciente que le queda al estudiante
            periodo_mas_reciente = estudiante.periodos.order_by('-fecha_inicio').first()
            
            if periodo_mas_reciente:
                # Obtener los datos del estudiante en ese período
                try:
                    usuario_periodo_reciente = UsuarioPeriodo.objects.get(
                        usuario=estudiante,
                        periodo=periodo_mas_reciente
                    )
                    
                    # ⭐ ACTUALIZAR CAMPOS DEL MODELO USUARIO (solo semestre y grupo para estudiantes)
                    estudiante.semestre = usuario_periodo_reciente.semestre or ""
                    estudiante.grupo = usuario_periodo_reciente.grupo or ""
                    estudiante.save()
                    
                    return JsonResponse({
                        "mensaje": f"Estudiante removido del período {periodo.codigo}. Datos actualizados con el período {periodo_mas_reciente.codigo}"
                    })
                    
                except UsuarioPeriodo.DoesNotExist:
                    # No debería ocurrir, pero por si acaso
                    estudiante.save()
                    return JsonResponse({
                        "mensaje": f"Estudiante removido del período {periodo.codigo}"
                    })
            else:
                # ⭐ SI NO LE QUEDAN PERÍODOS, DESACTIVAR EL ESTUDIANTE (soft delete)
                asesorias_activas = Asesoria.objects.filter(
                    estudiante=estudiante, estado__in=['Aprobada', 'En curso']
                )
                if asesorias_activas.exists():
                    return JsonResponse(
                        {"mensaje": "No se puede eliminar el estudiante porque tiene asesorías activas (Aprobada o En curso). Finalice o cancele esas asesorías primero."},
                        status=400,
                    )

                estudiante.is_active = False
                estudiante.save()

                return JsonResponse({
                    "mensaje": "Estudiante desactivado exitosamente. Su historial de asesorías se conserva."
                })
            
        except Exception as e:
            return JsonResponse({"mensaje": f"Error al eliminar: {str(e)}"}, status=500)

@csrf_exempt
def crear_docente(request):
    """Crea un nuevo usuario con rol Docente - CON SOPORTE COMPLETO DE PERIODOS"""
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol != "Director":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            data = json.loads(request.body)
            
            # Validar campos requeridos
            if "correo" not in data or "subtipo_docente" not in data:
                return JsonResponse({"mensaje": "El correo y subtipo del docente son requeridos"}, status=400)
            
            if "nombre_usuario" not in data:
                return JsonResponse({"mensaje": "El nombre es requerido"}, status=400)
            
            # Validación de correo
            try:
                from .utils import validar_correo_completo
                correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
                if not correo_valido:
                    return JsonResponse({
                        "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                    }, status=400)
            except ImportError:
                if "@" not in data["correo"]:
                    return JsonResponse({
                        "mensaje": "Correo electrónico inválido"
                    }, status=400)
            
            # Validar que exista periodo activo
            periodo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener el subtipo del director desde UsuarioPeriodo
            try:
                director_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo
                )
                subtipo_director = director_periodo.subtipo_director
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "El director no está registrado en el periodo activo"
                }, status=400)
            
            # Verificar que el subtipo_docente corresponda al subtipo_director
            subtipo_docente_permitido = None
            
            mapeo_subtipos = {
                "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
                "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
                "Director de Humanidades": "Docente de Humanidades",
                "Director de Idiomas": "Docente de Idiomas",
                "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
            }
            
            subtipo_docente_permitido = mapeo_subtipos.get(subtipo_director)
            
            if not subtipo_docente_permitido:
                return JsonResponse({
                    "mensaje": f"Subtipo de director no reconocido: {subtipo_director}"
                }, status=400)
            
            if data["subtipo_docente"] != subtipo_docente_permitido:
                return JsonResponse({
                    "mensaje": f"Como {subtipo_director}, solo puede crear docentes de tipo {subtipo_docente_permitido}"
                }, status=400)
            
            # Verificar si ya existe un usuario con el mismo correo
            if Usuario.objects.filter(correo=data["correo"]).exists():
                return JsonResponse({"mensaje": "Ya existe un usuario con este correo por favor contactar con el Administrador"}, status=400)
            
            # Generar contraseña aleatoria
            try:
                from .utils import generar_contraseña
                contraseña = generar_contraseña()
            except ImportError:
                import random
                import string
                contraseña = ''.join(random.choices(string.ascii_letters + string.digits, k=10))
            
            # Crear el nuevo usuario (sin asignar subtipo_docente en el modelo Usuario)
            nuevo_docente = Usuario(
                nombre_usuario=data["nombre_usuario"],
                correo=data["correo"],
                rol="Docente",
                subtipo_docente=data["subtipo_docente"],
                is_active=data.get("is_active", True),
                is_staff=False,
                is_superuser=False
            )
            nuevo_docente.set_password(contraseña)
            nuevo_docente.save()
            
            # Crear el registro en UsuarioPeriodo
            try:
                usuario_periodo = UsuarioPeriodo.objects.create(
                    usuario=nuevo_docente,
                    periodo=periodo,
                    rol="Docente",
                    subtipo_docente=data["subtipo_docente"],
                    activo=True
                )
            except Exception as e:
                nuevo_docente.delete()
                return JsonResponse({
                    "mensaje": f"Error al asociar el docente al periodo: {str(e)}"
                }, status=500)
            
            context = {
                'nombre_usuario':   nuevo_docente.nombre_usuario,
                'correo':           data["correo"],
                'contraseña':       contraseña,
                'subtipo_docente':  data["subtipo_docente"],
                'periodo':          periodo.codigo,
            }

            html_content = render_to_string('emails/crear_docente.html', context)

            try:
                msg = EmailMultiAlternatives(
                    subject="Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
                    body="",
                    from_email="academicadvisingcesmag@gmail.com",
                    to=[data["correo"]],
                )
                msg.attach_alternative(html_content, "text/html")

                logo_paths = {
                    'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                    'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                }
                for cid, path in logo_paths.items():
                    with open(path, 'rb') as f:
                        img = MIMEImage(f.read())
                        img.add_header('Content-ID', f'<{cid}>')
                        img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                        msg.attach(img)

                msg.send(fail_silently=False)

            except Exception as e:
                nuevo_docente.delete()
                return JsonResponse({
                    "mensaje": f"Error al enviar el correo de contraseña: {str(e)}. Docente no creado."
                }, status=500)
            
            return JsonResponse({
                "mensaje": "Docente creado exitosamente. Contraseña enviada por correo.",
                "id": nuevo_docente.id,
                "periodo": periodo.codigo,
                "correo_verificado": True
            }, status=201)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def listar_usuarios_por_periodo(request, periodo_id):
    """Lista todos los usuarios registrados en un periodo específico CON SUS DATOS ESPECÍFICOS DEL PERIODO"""
    if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    try:
        periodo = Periodo.objects.get(id=periodo_id)
    except Periodo.DoesNotExist:
        return JsonResponse({"mensaje": "Periodo no encontrado"}, status=404)
    
    # Obtener usuarios con sus datos específicos del periodo
    usuarios_periodo = UsuarioPeriodo.objects.filter(periodo=periodo).select_related('usuario')
    
    data = {
        "periodo": {
            "id": periodo.id,
            "codigo": periodo.codigo,
            "activo": periodo.activo,
            "fecha_inicio": periodo.fecha_inicio.isoformat(),
            "fecha_fin": periodo.fecha_fin.isoformat()
        },
        "total_usuarios": usuarios_periodo.count(),
        "usuarios": []
    }
    
    usuarios_por_rol = {}
    
    for usuario_periodo in usuarios_periodo:
        usuario = usuario_periodo.usuario
        
        # ⭐ IMPORTANTE: Usar ROL del periodo específico
        usuario_data = {
            "id": usuario.id,
            "nombre_usuario": usuario.nombre_usuario,
            "correo": usuario.correo,
            "rol": usuario_periodo.rol,  # ⭐ ROL DEL PERIODO (no de Usuario)
            "is_active": usuario.is_active,
            # DATOS ESPECÍFICOS DEL PERIODO:
            "subtipo_director": usuario_periodo.subtipo_director or "",
            "subtipo_docente": usuario_periodo.subtipo_docente or "",
            "semestre": usuario_periodo.semestre or "",
            "grupo": usuario_periodo.grupo or ""
        }
        
        # Agrupar por rol DEL PERIODO
        rol = usuario_periodo.rol  # ⭐ Usar rol del periodo
        if rol not in usuarios_por_rol:
            usuarios_por_rol[rol] = {
                "total": 0,
                "usuarios": []
            }
        
        usuarios_por_rol[rol]["total"] += 1
        usuarios_por_rol[rol]["usuarios"].append(usuario_data)
        
        # También agregar a la lista general
        data["usuarios"].append(usuario_data)
    
    data["usuarios_por_rol"] = usuarios_por_rol
    
    return JsonResponse(data)

@csrf_exempt
def transferir_usuarios_a_periodo(request):
    """
    Transfiere usuarios de un periodo a otro - CON VALIDACIÓN DE PERIODO DESTINO ACTIVO.
    Los datos se guardan SOLO en el periodo destino (activo).
    """
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            data = json.loads(request.body)
            
            if "periodo_origen_id" not in data or "periodo_destino_id" not in data:
                return JsonResponse({
                    "mensaje": "Se requieren periodo_origen_id y periodo_destino_id"
                }, status=400)
            
            if "usuario_ids" not in data or not data["usuario_ids"]:
                return JsonResponse({
                    "mensaje": "Debe seleccionar al menos un usuario para transferir"
                }, status=400)
            
            try:
                periodo_origen = Periodo.objects.get(id=data["periodo_origen_id"])
                periodo_destino = Periodo.objects.get(id=data["periodo_destino_id"])
            except Periodo.DoesNotExist:
                return JsonResponse({"mensaje": "Uno o ambos periodos no existen"}, status=404)
            
            # VALIDACIÓN: El periodo destino DEBE ser el periodo activo
            periodo_activo = obtener_periodo_activo()
            if not periodo_activo:
                return JsonResponse({
                    "mensaje": "No hay un periodo activo disponible. No se pueden realizar transferencias."
                }, status=400)
            
            if periodo_destino.id != periodo_activo.id:
                return JsonResponse({
                    "mensaje": f"ERROR: Solo se puede transferir al periodo activo ({periodo_activo.codigo}). El periodo destino seleccionado ({periodo_destino.codigo}) no está activo."
                }, status=400)
            
            # VALIDACIÓN: Periodo destino debe ser posterior al origen
            try:
                anio_origen, semestre_origen = map(int, periodo_origen.codigo.split('-'))
                anio_destino, semestre_destino = map(int, periodo_destino.codigo.split('-'))
                
                if anio_destino < anio_origen or (anio_destino == anio_origen and semestre_destino <= semestre_origen):
                    return JsonResponse({
                        "mensaje": f"Error: El periodo destino ({periodo_destino.codigo}) debe ser posterior al periodo origen ({periodo_origen.codigo}). "
                                   f"Por ejemplo: Origen 2025-2 → Destino 2026-1 (Correcto). "
                                   f"Origen 2026-1 → Destino 2025-2 (Incorrecto)."
                    }, status=400)
            except (ValueError, IndexError):
                return JsonResponse({
                    "mensaje": "Error en el formato de los códigos de periodo. Debe ser AAAA-S"
                }, status=400)
            
            usuario_ids = data.get("usuario_ids", [])
            actualizaciones_estudiantes = data.get("actualizaciones_estudiantes", {})
            
            usuarios = periodo_origen.usuarios.filter(id__in=usuario_ids)
            
            if not usuarios.exists():
                return JsonResponse({
                    "mensaje": "No se encontraron usuarios válidos para transferir"
                }, status=404)
            
            resultados = {
                "total_usuarios": usuarios.count(),
                "usuarios_transferidos": 0,
                "usuarios_ya_existentes": 0,
                "estudiantes_actualizados": 0,
                "detalles": []
            }
            
            with transaction.atomic():
                for usuario in usuarios:
                    if usuario.periodos.filter(id=periodo_destino.id).exists():
                        resultados["usuarios_ya_existentes"] += 1
                        mensaje = f"Ya registrado en {periodo_destino.codigo}"
                        
                        # ACTUALIZAR EN PERIODO ACTIVO (DESTINO) - PARA TODOS LOS ROLES
                        if usuario.rol == "Estudiante" and str(usuario.id) in actualizaciones_estudiantes:
                            actualizacion = actualizaciones_estudiantes[str(usuario.id)]
                            
                            if not actualizacion.get("semestre") or not actualizacion.get("grupo"):
                                resultados["detalles"].append({
                                    "usuario": usuario.correo,
                                    "nombre": usuario.nombre_usuario,
                                    "accion": "error",
                                    "mensaje": "Falta especificar semestre o grupo"
                                })
                                continue
                            
                            semestre_anterior = usuario.semestre
                            grupo_anterior = usuario.grupo
                            
                            # ACTUALIZAR EN PERIODO ACTIVO
                            usuario.actualizar_datos_periodo(
                                periodo=periodo_destino,
                                semestre=actualizacion["semestre"],
                                grupo=actualizacion["grupo"]
                            )
                            
                            # ACTUALIZAR TAMBIÉN EN EL MODELO BASE PARA COMPATIBILIDAD
                            usuario.semestre = actualizacion["semestre"]
                            usuario.grupo = actualizacion["grupo"]
                            usuario.save()
                            
                            resultados["estudiantes_actualizados"] += 1
                            mensaje += f" - Actualizado: Sem {semestre_anterior}→{actualizacion['semestre']}, Grupo {grupo_anterior}→{actualizacion['grupo']}"
                        else:
                            # COPIAR DATOS DEL PERIODO ORIGEN AL DESTINO PARA OTROS ROLES
                            try:
                                usuario_periodo_origen = UsuarioPeriodo.objects.get(
                                    usuario=usuario,
                                    periodo=periodo_origen
                                )
                                
                                # ⭐ Datos a copiar según el rol DEL PERIODO ORIGEN
                                datos_copiar = {
                                    'rol': usuario_periodo_origen.rol  # ⭐ COPIAR EL ROL
                                }
                                
                                if usuario_periodo_origen.rol == "Docente":
                                    datos_copiar['subtipo_docente'] = usuario_periodo_origen.subtipo_docente
                                elif usuario_periodo_origen.rol == "Director":
                                    datos_copiar['subtipo_director'] = usuario_periodo_origen.subtipo_director
                                elif usuario_periodo_origen.rol == "Estudiante":
                                    # Si hay actualizaciones, usarlas; si no, copiar del origen
                                    if str(usuario.id) in actualizaciones_estudiantes:
                                        actualizacion = actualizaciones_estudiantes[str(usuario.id)]
                                        
                                        if not actualizacion.get("semestre") or not actualizacion.get("grupo"):
                                            resultados["detalles"].append({
                                                "usuario": usuario.correo,
                                                "nombre": usuario.nombre_usuario,
                                                "accion": "error",
                                                "mensaje": "Transferido pero falta especificar semestre o grupo"
                                            })
                                            continue
                                        
                                        datos_copiar['semestre'] = actualizacion["semestre"]
                                        datos_copiar['grupo'] = actualizacion["grupo"]
                                        
                                        resultados["estudiantes_actualizados"] += 1
                                        mensaje += f" - Actualizado semestre/grupo"
                                    else:
                                        # Copiar del origen
                                        datos_copiar['semestre'] = usuario_periodo_origen.semestre
                                        datos_copiar['grupo'] = usuario_periodo_origen.grupo
                                
                                # Actualizar en periodo destino
                                usuario.actualizar_datos_periodo(
                                    periodo=periodo_destino,
                                    **datos_copiar
                                )
                                
                            except UsuarioPeriodo.DoesNotExist:
                                pass
                        
                        resultados["detalles"].append({
                            "usuario": usuario.correo,
                            "nombre": usuario.nombre_usuario,
                            "rol": usuario.rol,
                            "accion": "ya_existe",
                            "mensaje": mensaje
                        })
                    else:
                        # AGREGAR AL PERIODO ACTIVO
                        usuario.periodos.add(periodo_destino)
                        resultados["usuarios_transferidos"] += 1
                        mensaje = f"Agregado a {periodo_destino.codigo}"
                        
                        # COPIAR DATOS DEL PERIODO ORIGEN AL DESTINO
                        try:
                            usuario_periodo_origen = UsuarioPeriodo.objects.get(
                                usuario=usuario,
                                periodo=periodo_origen
                            )
                            
                            # ⭐ Datos a copiar según el rol DEL PERIODO ORIGEN
                            datos_copiar = {
                                'rol': usuario_periodo_origen.rol  # ⭐ COPIAR EL ROL (CRÍTICO)
                            }
                            
                            # ⭐ Copiar campos específicos según el rol
                            if usuario_periodo_origen.rol == "Docente":
                                datos_copiar['subtipo_docente'] = usuario_periodo_origen.subtipo_docente
                            elif usuario_periodo_origen.rol == "Director":
                                datos_copiar['subtipo_director'] = usuario_periodo_origen.subtipo_director
                            elif usuario_periodo_origen.rol == "Estudiante":
                                # Si hay actualizaciones, usarlas; si no, copiar del origen
                                if str(usuario.id) in actualizaciones_estudiantes:
                                    actualizacion = actualizaciones_estudiantes[str(usuario.id)]
                                    
                                    if not actualizacion.get("semestre") or not actualizacion.get("grupo"):
                                        resultados["detalles"].append({
                                            "usuario": usuario.correo,
                                            "nombre": usuario.nombre_usuario,
                                            "accion": "error",
                                            "mensaje": "Transferido pero falta especificar semestre o grupo"
                                        })
                                        continue
                                    
                                    datos_copiar['semestre'] = actualizacion["semestre"]
                                    datos_copiar['grupo'] = actualizacion["grupo"]
                                    
                                    # ACTUALIZAR TAMBIÉN EN EL MODELO BASE
                                    usuario.semestre = actualizacion["semestre"]
                                    usuario.grupo = actualizacion["grupo"]
                                    usuario.save()
                                    
                                    resultados["estudiantes_actualizados"] += 1
                                    mensaje += f" - Actualizado: Sem {usuario_periodo_origen.semestre}→{actualizacion['semestre']}, Grupo {usuario_periodo_origen.grupo}→{actualizacion['grupo']}"
                                else:
                                    # Copiar del origen
                                    datos_copiar['semestre'] = usuario_periodo_origen.semestre
                                    datos_copiar['grupo'] = usuario_periodo_origen.grupo
                            elif usuario_periodo_origen.rol == "Administrador":
                                # Administrador no tiene campos específicos adicionales
                                pass
                            
                            # ⭐ Actualizar en periodo destino CON TODOS LOS DATOS
                            usuario.actualizar_datos_periodo(
                                periodo=periodo_destino,
                                **datos_copiar
                            )
                            
                        except UsuarioPeriodo.DoesNotExist:
                            # Si no existe en el periodo origen, usar datos del modelo Usuario
                            datos_copiar = {
                                'rol': usuario.rol  # ⭐ Usar rol del modelo Usuario como fallback
                            }
                            
                            if usuario.rol == "Docente":
                                datos_copiar['subtipo_docente'] = usuario.subtipo_docente
                            elif usuario.rol == "Director":
                                datos_copiar['subtipo_director'] = usuario.subtipo_director
                            elif usuario.rol == "Estudiante":
                                if str(usuario.id) in actualizaciones_estudiantes:
                                    actualizacion = actualizaciones_estudiantes[str(usuario.id)]
                                    datos_copiar['semestre'] = actualizacion.get("semestre", usuario.semestre)
                                    datos_copiar['grupo'] = actualizacion.get("grupo", usuario.grupo)
                                else:
                                    datos_copiar['semestre'] = usuario.semestre
                                    datos_copiar['grupo'] = usuario.grupo
                            
                            usuario.actualizar_datos_periodo(
                                periodo=periodo_destino,
                                **datos_copiar
                            )
                            
                        except UsuarioPeriodo.DoesNotExist:
                            pass
                        
                        resultados["detalles"].append({
                            "usuario": usuario.correo,
                            "nombre": usuario.nombre_usuario,
                            "rol": usuario.rol,
                            "accion": "transferido",
                            "mensaje": mensaje
                        })
            
            mensaje_respuesta = f"Transferencia completada al periodo activo ({periodo_destino.codigo}). {resultados['usuarios_transferidos']} usuarios transferidos"
            if resultados['estudiantes_actualizados'] > 0:
                mensaje_respuesta += f", {resultados['estudiantes_actualizados']} estudiantes actualizados"
            mensaje_respuesta += "."
            
            return JsonResponse({
                "mensaje": mensaje_respuesta,
                "periodo_origen": periodo_origen.codigo,
                "periodo_destino": periodo_destino.codigo,
                "resultados": resultados
            }, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def importar_estudiantes_excel_actualizar(request):
    """
    Importa estudiantes desde Excel y ACTUALIZA su periodo, semestre y grupo.
    SOLO actualiza en el periodo activo.
    CORRIGE: Limpia campos de roles anteriores y actualiza el rol correctamente.
    """
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        if 'archivo' not in request.FILES:
            return JsonResponse({"mensaje": "No se ha enviado ningún archivo"}, status=400)
        
        archivo = request.FILES['archivo']
        
        if not archivo.name.endswith(('.xlsx', '.xls')):
            return JsonResponse({"mensaje": "El archivo debe ser de formato Excel (.xlsx o .xls)"}, status=400)
        
        try:
            df = pd.read_excel(archivo)
            indices_columnas = {'A': 0, 'H': 7, 'M': 12, 'C': 2}
            
            max_indice = max(indices_columnas.values())
            if len(df.columns) <= max_indice:
                return JsonResponse({
                    "mensaje": f"El archivo no tiene suficientes columnas. Se requieren al menos {max_indice + 1} columnas"
                }, status=400)
            
            codigo_periodo_excel = None
            for index, row in df.iterrows():
                codigo_temp = str(row.iloc[indices_columnas['A']]).strip() if pd.notna(row.iloc[indices_columnas['A']]) else ""
                if codigo_temp and codigo_temp != "nan":
                    codigo_periodo_excel = codigo_temp
                    break
            
            if not codigo_periodo_excel:
                return JsonResponse({
                    "mensaje": "No se encontró código de periodo en el Excel (columna A)"
                }, status=400)
            
            # VALIDACIÓN: DEBE SER EL PERIODO ACTIVO
            periodo_activo = obtener_periodo_activo()
            if not periodo_activo:
                return JsonResponse({
                    "mensaje": "No hay un periodo activo disponible. No se pueden importar estudiantes."
                }, status=400)
            
            if codigo_periodo_excel != periodo_activo.codigo:
                return JsonResponse({
                    "mensaje": f"ERROR: El periodo en el Excel ({codigo_periodo_excel}) debe coincidir con el periodo activo ({periodo_activo.codigo})."
                }, status=400)
            
            periodo = periodo_activo
            
            resultados = {
                'exitosos': 0,
                'errores': 0,
                'actualizados': 0,
                'creados': 0,
                'detalles_errores': [],
                'estudiantes_procesados': [],
                'periodo': periodo.codigo
            }
            
            with transaction.atomic():
                for index, row in df.iterrows():
                    try:
                        nombre = str(row.iloc[indices_columnas['H']]).strip() if pd.notna(row.iloc[indices_columnas['H']]) else ""
                        correo = str(row.iloc[indices_columnas['M']]).strip() if pd.notna(row.iloc[indices_columnas['M']]) else ""
                        codigo_semestre_grupo = str(row.iloc[indices_columnas['C']]).strip() if pd.notna(row.iloc[indices_columnas['C']]) else ""
                        
                        if not nombre or nombre == "nan":
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Nombre vacío o inválido")
                            continue
                        
                        if not correo or correo == "nan" or "@" not in correo:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Correo vacío o inválido")
                            continue
                        
                        correo_valido, mensaje_validacion = validar_correo_completo(correo)
                        if not correo_valido:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: {mensaje_validacion}")
                            continue
                        
                        semestre, grupo = extraer_semestre_grupo(codigo_semestre_grupo)
                        if not semestre or not grupo:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: No se pudo extraer semestre/grupo de '{codigo_semestre_grupo}'")
                            continue
                        
                        semestres_validos = [choice[0] for choice in Usuario.SEMESTRES]
                        if semestre not in semestres_validos:
                            resultados['errores'] += 1
                            resultados['detalles_errores'].append(f"Fila {index + 2}: Semestre '{semestre}' no válido")
                            continue
                        
                        usuario_existente = Usuario.objects.filter(correo=correo).first()
                        
                        if usuario_existente:
                            # ⭐ GUARDAR ROL ANTERIOR PARA LIMPIEZA
                            rol_anterior = usuario_existente.rol
                            
                            # ⭐ LIMPIAR CAMPOS DEL ROL ANTERIOR
                            if rol_anterior == "Director":
                                usuario_existente.subtipo_director = ""
                            elif rol_anterior == "Docente":
                                # Limpiar relaciones con áreas y asignaturas
                                areas_asignadas = usuario_existente.areas_asignadas.all()
                                for area in areas_asignadas:
                                    area.docentes.remove(usuario_existente)
                                    if area.docentes.count() == 0:
                                        asignaturas_area = area.asignaturas.all()
                                        asignaturas_area.delete()
                                        area.delete()
                                
                                asignaturas_asignadas = usuario_existente.asignaturas_dictadas.filter(usar_docentes_area=False)
                                for asignatura in asignaturas_asignadas:
                                    asignatura.docentes.remove(usuario_existente)
                                    if asignatura.docentes.count() == 0:
                                        asignatura.delete()
                                
                                usuario_existente.subtipo_docente = ""
                            elif rol_anterior == "Administrador":
                                # No hay campos específicos que limpiar
                                pass
                            
                            # ⭐ ACTUALIZAR CON DATOS DE ESTUDIANTE
                            usuario_existente.nombre_usuario = nombre
                            usuario_existente.rol = "Estudiante"  # ⭐ ACTUALIZAR ROL
                            usuario_existente.semestre = semestre
                            usuario_existente.grupo = grupo
                            usuario_existente.is_staff = False  # Los estudiantes no son staff
                            usuario_existente.is_superuser = False
                            usuario_existente.save()
                            
                            # ⭐ ACTUALIZAR EN UsuarioPeriodo
                            usuario_existente.actualizar_datos_periodo(
                                periodo=periodo,
                                rol='Estudiante',
                                semestre=semestre,
                                grupo=grupo,
                                subtipo_director="",  # ⭐ LIMPIAR
                                subtipo_docente=""    # ⭐ LIMPIAR
                            )
                            
                            # Agregar al período si no está ya
                            ya_en_periodo = usuario_existente.periodos.filter(id=periodo.id).exists()
                            if not ya_en_periodo:
                                usuario_existente.periodos.add(periodo)
                            
                            resultados['exitosos'] += 1
                            resultados['actualizados'] += 1
                            resultados['estudiantes_procesados'].append({
                                'nombre': nombre,
                                'correo': correo,
                                'semestre': semestre,
                                'grupo': grupo,
                                'accion': 'actualizado',
                                'agregado_a_periodo': not ya_en_periodo,
                                'rol_anterior': rol_anterior if rol_anterior != 'Estudiante' else None
                            })
                            
                        else:
                            # CREAR NUEVO ESTUDIANTE
                            contraseña = generar_contraseña()
                            
                            nuevo_estudiante = Usuario(
                                nombre_usuario=nombre,
                                correo=correo,
                                rol="Estudiante",
                                semestre=semestre,
                                grupo=grupo,
                                subtipo_director="",  # ⭐ ASEGURAR VACÍO
                                subtipo_docente="",   # ⭐ ASEGURAR VACÍO
                                is_active=True,
                                is_staff=False,
                                is_superuser=False
                            )
                            nuevo_estudiante.set_password(contraseña)
                            nuevo_estudiante.save()
                            nuevo_estudiante.periodos.add(periodo)
                            
                            # ACTUALIZAR EN UsuarioPeriodo
                            nuevo_estudiante.actualizar_datos_periodo(
                                periodo=periodo,
                                rol='Estudiante',
                                semestre=semestre,
                                grupo=grupo,
                                subtipo_director="",
                                subtipo_docente=""
                            )
                            
                            context = {
                                'nombre_usuario': nuevo_estudiante.nombre_usuario,
                                'correo':         correo,
                                'contraseña':     contraseña,
                                'semestre':       nuevo_estudiante.get_semestre_display(),
                                'grupo':          nuevo_estudiante.grupo,
                                'periodo':        periodo.codigo,
                            }

                            html_content = render_to_string('emails/importar_estudiantes_excel_actualizar.html', context)

                            try:
                                msg = EmailMultiAlternatives(
                                    subject="Acceso al Sistema de Asesorías CESMAG (Academic Advising)",
                                    body="",
                                    from_email="academicadvisingcesmag@gmail.com",
                                    to=[correo],
                                )
                                msg.attach_alternative(html_content, "text/html")

                                logo_paths = {
                                    'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                                    'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
                                }
                                for cid, path in logo_paths.items():
                                    with open(path, 'rb') as f:
                                        img = MIMEImage(f.read())
                                        img.add_header('Content-ID', f'<{cid}>')
                                        img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                                        msg.attach(img)

                                msg.send(fail_silently=False)
                                correo_enviado = True
                            except Exception as e:
                                nuevo_estudiante.delete()
                                resultados['errores'] += 1
                                resultados['detalles_errores'].append(f"Fila {index + 2}: Error al enviar correo - {str(e)}")
                                continue
                            
                            resultados['exitosos'] += 1
                            resultados['creados'] += 1
                            resultados['estudiantes_procesados'].append({
                                'nombre': nombre,
                                'correo': correo,
                                'semestre': semestre,
                                'grupo': grupo,
                                'accion': 'creado',
                                'correo_enviado': correo_enviado
                            })
                        
                    except Exception as e:
                        resultados['errores'] += 1
                        resultados['detalles_errores'].append(f"Fila {index + 2}: Error: {str(e)}")
                        continue
            
            mensaje_final = f"Procesamiento completado para el periodo activo {periodo.codigo}. "
            mensaje_final += f"{resultados['creados']} creados, {resultados['actualizados']} actualizados"
            if resultados['errores'] > 0:
                mensaje_final += f", {resultados['errores']} errores"
            
            return JsonResponse({
                "mensaje": mensaje_final,
                "resultados": resultados
            }, status=200)
            
        except Exception as e:
            return JsonResponse({
                "mensaje": f"Error al procesar el archivo: {str(e)}"
            }, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def historial_periodos_usuario(request, usuario_id):
    """Obtiene el historial completo de periodos de un usuario"""
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    if request.user.id != usuario_id and request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    try:
        usuario = Usuario.objects.get(id=usuario_id)
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Usuario no encontrado"}, status=404)
    
    periodos = usuario.periodos.all().order_by('-fecha_inicio')
    
    data = {
        "usuario": {
            "id": usuario.id,
            "nombre_usuario": usuario.nombre_usuario,
            "correo": usuario.correo,
            "rol": usuario.rol
        },
        "total_periodos": periodos.count(),
        "periodo_actual": None,
        "periodos_historicos": []
    }
    
    for periodo in periodos:
        periodo_info = {
            "id": periodo.id,
            "codigo": periodo.codigo,
            "fecha_inicio": periodo.fecha_inicio.isoformat(),
            "fecha_fin": periodo.fecha_fin.isoformat(),
            "activo": periodo.activo
        }
        
        if periodo.activo:
            data["periodo_actual"] = periodo_info
        else:
            data["periodos_historicos"].append(periodo_info)
    
    return JsonResponse(data)


@csrf_exempt
def listar_docentes(request):
    """Obtiene todos los docentes DEL PERIODO ACTIVO según el subtipo del director"""
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol != "Director":
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        try:
            # Validar periodo activo
            periodo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo del director desde UsuarioPeriodo
            try:
                director_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo
                )
                subtipo_director = director_periodo.subtipo_director
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "El director no está registrado en el periodo activo"
                }, status=400)
            
            # Mapeo de subtipos
            mapeo_subtipos = {
                "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
                "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
                "Director de Humanidades": "Docente de Humanidades",
                "Director de Idiomas": "Docente de Idiomas",
                "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
            }
            
            subtipo_docente_permitido = mapeo_subtipos.get(subtipo_director)
            
            if not subtipo_docente_permitido:
                return JsonResponse({
                    "mensaje": f"Subtipo de director no reconocido: {subtipo_director}"
                }, status=400)
            
            # Obtener docentes del periodo activo con el subtipo correspondiente
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo,
                usuario__rol="Docente",
                subtipo_docente=subtipo_docente_permitido,
                activo=True
            ).select_related('usuario')
            
            data = []
            for up in usuarios_periodo:
                docente = up.usuario
                data.append({
                    "id": docente.id,
                    "nombre_usuario": docente.nombre_usuario,
                    "correo": docente.correo,
                    "rol": docente.rol,
                    "subtipo_docente": up.subtipo_docente,
                    "is_active": docente.is_active,
                    "periodo": periodo.codigo
                })
            
            return JsonResponse(data, safe=False)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_docente(request, docente_id):
    """Obtiene, actualiza o elimina un docente DEL PERIODO ACTIVO"""
    if not request.user.is_authenticated or request.user.rol != "Director":
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    # Validar periodo activo
    periodo, error_response = validar_periodo_activo()
    if error_response:
        return error_response
    
    # Obtener subtipo del director
    try:
        director_periodo = UsuarioPeriodo.objects.get(
            usuario=request.user,
            periodo=periodo
        )
        subtipo_director = director_periodo.subtipo_director
    except UsuarioPeriodo.DoesNotExist:
        return JsonResponse({
            "mensaje": "El director no está registrado en el periodo activo"
        }, status=400)
    
    # Mapeo de subtipos
    mapeo_subtipos = {
        "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
        "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
        "Director de Humanidades": "Docente de Humanidades",
        "Director de Idiomas": "Docente de Idiomas",
        "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
    }
    
    subtipo_docente_permitido = mapeo_subtipos.get(subtipo_director)
    
    try:
        # Verificar que exista el docente
        docente = Usuario.objects.get(id=docente_id, rol="Docente")
        
        # Verificar que el docente esté en el periodo activo con el subtipo correcto
        try:
            usuario_periodo = UsuarioPeriodo.objects.get(
                usuario=docente,
                periodo=periodo,
                subtipo_docente=subtipo_docente_permitido
            )
        except UsuarioPeriodo.DoesNotExist:
            return JsonResponse({
                "mensaje": "Docente no encontrado en el periodo activo o no tiene permisos para gestionarlo"
            }, status=404)
            
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Docente no encontrado"}, status=404)
    
    # GET: Obtener detalle de un docente
    if request.method == "GET":
        data = {
            "id": docente.id,
            "nombre_usuario": docente.nombre_usuario,
            "correo": docente.correo,
            "rol": docente.rol,
            "subtipo_docente": usuario_periodo.subtipo_docente,
            "is_active": docente.is_active,
            "periodo": periodo.codigo
        }
        return JsonResponse(data)
    
    # PUT: Actualizar un docente
    elif request.method == "PUT":
        try:
            data = json.loads(request.body)
            
            # Actualizar datos básicos del usuario
            if "nombre_usuario" in data:
                docente.nombre_usuario = data["nombre_usuario"]
                
            if "correo" in data:
                # Validación de correo
                try:
                    from .utils import validar_correo_completo
                    correo_valido, mensaje_validacion = validar_correo_completo(data["correo"])
                    if not correo_valido:
                        return JsonResponse({
                            "mensaje": f"Correo electrónico inválido: {mensaje_validacion}"
                        }, status=400)
                except ImportError:
                    if "@" not in data["correo"]:
                        return JsonResponse({
                            "mensaje": "Correo electrónico inválido"
                        }, status=400)
                
                # Verificar duplicados
                if Usuario.objects.filter(correo=data["correo"]).exclude(id=docente_id).exists():
                    return JsonResponse({"mensaje": "El correo ya está en uso por otro usuario"}, status=400)
                docente.correo = data["correo"]
            
            # No permitir cambio de rol
            if "rol" in data and data["rol"] != "Docente":
                return JsonResponse({"mensaje": "No se permite cambiar el rol de un Docente"}, status=400)
            
            # No permitir cambio de subtipo
            if "subtipo_docente" in data and data["subtipo_docente"] != subtipo_docente_permitido:
                return JsonResponse({
                    "mensaje": f"No se permite cambiar el subtipo de un {subtipo_docente_permitido}"
                }, status=400)
            
            if "is_active" in data:
                docente.is_active = data["is_active"]
            
            if "password" in data and data["password"]:
                docente.set_password(data["password"])
            
            docente.save()
            
            return JsonResponse({"mensaje": "Docente actualizado exitosamente"})
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # DELETE: Eliminar un docente del periodo activo
    elif request.method == "DELETE":
        try:
            # Eliminar la relación en UsuarioPeriodo
            UsuarioPeriodo.objects.filter(
                usuario=docente,
                periodo=periodo
            ).delete()
            
            # Remover el período de la relación many-to-many
            docente.periodos.remove(periodo)
            
            # ⭐ ACTUALIZAR MODELO USUARIO CON DATOS DEL PERIODO MÁS RECIENTE
            # Obtener el período más reciente que le queda al docente
            periodo_mas_reciente = docente.periodos.order_by('-fecha_inicio').first()
            
            if periodo_mas_reciente:
                # Obtener los datos del docente en ese período
                try:
                    usuario_periodo_reciente = UsuarioPeriodo.objects.get(
                        usuario=docente,
                        periodo=periodo_mas_reciente
                    )
                    
                    # ⭐ ACTUALIZAR CAMPOS DEL MODELO USUARIO (solo subtipo_docente para docentes)
                    docente.subtipo_docente = usuario_periodo_reciente.subtipo_docente or ""
                    docente.save()
                    
                    return JsonResponse({
                        "mensaje": f"Docente removido del período {periodo.codigo}. Datos actualizados con el período {periodo_mas_reciente.codigo}"
                    })
                    
                except UsuarioPeriodo.DoesNotExist:
                    # No debería ocurrir, pero por si acaso
                    docente.save()
                    return JsonResponse({
                        "mensaje": f"Docente removido del período {periodo.codigo}"
                    })
            else:
                # ⭐ SI NO LE QUEDAN PERÍODOS, DESACTIVAR EL DOCENTE (soft delete)
                asesorias_activas = Asesoria.objects.filter(
                    docente=docente, estado__in=['Aprobada', 'En curso']
                )
                if asesorias_activas.exists():
                    return JsonResponse(
                        {"mensaje": "No se puede eliminar el docente porque tiene asesorías activas (Aprobada o En curso). Finalice o cancele esas asesorías primero."},
                        status=400,
                    )

                grupos_activos = GrupoInvestigacion.objects.filter(docente=docente)
                if grupos_activos.exists():
                    return JsonResponse(
                        {"mensaje": "No se puede eliminar el docente porque tiene grupos de investigación activos. Elimine los grupos primero."},
                        status=400,
                    )

                # Remover de M2M (sin eliminar áreas ni asignaturas)
                for area in docente.areas_asignadas.all():
                    area.docentes.remove(docente)
                for asignatura in docente.asignaturas_dictadas.filter(usar_docentes_area=False):
                    asignatura.docentes.remove(docente)

                docente.is_active = False
                docente.save()

                return JsonResponse({
                    "mensaje": "Docente desactivado exitosamente. Su historial de asesorías se conserva."
                })
            
        except Exception as e:
            return JsonResponse({"mensaje": f"Error al eliminar: {str(e)}"}, status=500)



@csrf_exempt
def gestionar_asignatura(request):
    """Crea, actualiza, elimina o lista asignaturas - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.user.rol not in ["Administrador", "Director", "Docente"]:
        return JsonResponse({"mensaje": "No tiene permisos para gestionar asignaturas"}, status=403)
    
    # POST: Crear una nueva asignatura
    if request.method == "POST":
        try:
            data = json.loads(request.body)
            
            campos_requeridos = ["nombre", "area", "semestre"]
            for campo in campos_requeridos:
                if campo not in data:
                    return JsonResponse({"mensaje": f"El campo '{campo}' es requerido"}, status=400)
            
            semestres_validos = [choice[0] for choice in Asignatura.SEMESTRES]
            if data["semestre"] not in semestres_validos:
                return JsonResponse({
                    "mensaje": f"Semestre no válido. Opciones válidas: {', '.join(semestres_validos)}"
                }, status=400)
            
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo del director/admin en el periodo activo
            if request.user.rol == "Director":
                try:
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    subtipo_director = usuario_periodo.subtipo_director
                except UsuarioPeriodo.DoesNotExist:
                    return JsonResponse({
                        "mensaje": "No está registrado como Director en el periodo activo"
                    }, status=400)
            else:
                subtipo_director = "Administración"
            
            # Obtener o crear el área
            area_nombre = data["area"]
            
            try:
                if request.user.rol == "Director":
                    area = Area.objects.get(
                        nombre=area_nombre,
                        subtipo_director=subtipo_director,
                        periodo=periodo_activo
                    )
                else:
                    area = Area.objects.get(
                        nombre=area_nombre,
                        periodo=periodo_activo
                    )
            except ObjectDoesNotExist:
                # Crear nueva área
                area = Area.objects.create(
                    nombre=area_nombre,
                    director_creador=request.user,
                    subtipo_director=subtipo_director,
                    periodo=periodo_activo
                )
            
            # Verificar si ya existe la asignatura
            if Asignatura.objects.filter(
                nombre=data["nombre"],
                area=area,
                periodo=periodo_activo
            ).exists():
                return JsonResponse({
                    "mensaje": f"Ya existe una asignatura con el nombre '{data['nombre']}' en el área '{area_nombre}' para el periodo activo"
                }, status=400)
            
            usar_docentes_area = data.get("usar_docentes_area", True)
            
            # Crear la asignatura
            nueva_asignatura = Asignatura(
                nombre=data["nombre"],
                area=area,
                semestre=data["semestre"],
                director_creador=request.user,
                subtipo_director=subtipo_director,
                usar_docentes_area=usar_docentes_area,
                periodo=periodo_activo
            )
            nueva_asignatura.save()
            
            # Agregar docentes específicos si no se usan los del área
            if not usar_docentes_area and "docentes" in data and isinstance(data["docentes"], list):
                for correo_docente in data["docentes"]:
                    try:
                        docente = Usuario.objects.get(correo=correo_docente)
                        # Verificar que sea docente en el periodo activo
                        if UsuarioPeriodo.objects.filter(
                            usuario=docente,
                            periodo=periodo_activo,
                            rol="Docente"
                        ).exists():
                            nueva_asignatura.docentes.add(docente)
                    except ObjectDoesNotExist:
                        pass
            
            # Obtener docentes para la respuesta
            if usar_docentes_area:
                docentes = list(area.docentes.values_list('correo', flat=True))
            else:
                docentes = list(nueva_asignatura.docentes.values_list('correo', flat=True))
            
            return JsonResponse({
                "mensaje": "Asignatura creada exitosamente",
                "id": nueva_asignatura.id,
                "nombre": nueva_asignatura.nombre,
                "area": nueva_asignatura.area.nombre,
                "semestre": nueva_asignatura.semestre,
                "semestre_display": nueva_asignatura.get_semestre_display(),
                "usar_docentes_area": usar_docentes_area,
                "docentes": docentes,
                "director_creador": nueva_asignatura.director_creador.correo,
                "subtipo_director": nueva_asignatura.subtipo_director,
                "periodo": {
                    "id": nueva_asignatura.periodo.id,
                    "codigo": nueva_asignatura.periodo.codigo
                }
            }, status=201)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # GET: Listar asignaturas del periodo activo
    elif request.method == "GET":
        try:
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener parámetros de filtrado
            area_id = request.GET.get('area')
            semestre = request.GET.get('semestre')
            docente_id = request.GET.get('docente')
            
            # Filtrar por periodo activo y permisos
            if request.user.rol == "Director":
                try:
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    asignaturas = Asignatura.objects.filter(
                        subtipo_director=usuario_periodo.subtipo_director,
                        periodo=periodo_activo
                    )
                except UsuarioPeriodo.DoesNotExist:
                    return JsonResponse({
                        "mensaje": "No está registrado como Director en el periodo activo"
                    }, status=400)
            else:
                asignaturas = Asignatura.objects.filter(periodo=periodo_activo)
            
            # Aplicar filtros adicionales
            if area_id:
                try:
                    asignaturas = asignaturas.filter(area_id=int(area_id))
                except ValueError:
                    return JsonResponse({"mensaje": "ID de área inválido"}, status=400)
            
            if semestre:
                asignaturas = asignaturas.filter(semestre=semestre)
            
            if docente_id:
                try:
                    docente_id = int(docente_id)
                    asignaturas_filtradas = []
                    
                    for asignatura in asignaturas:
                        # Verificar si el docente está activo en el periodo
                        if not UsuarioPeriodo.objects.filter(
                            usuario_id=docente_id,
                            periodo=periodo_activo,
                            rol="Docente"
                        ).exists():
                            continue
                        
                        if asignatura.usar_docentes_area:
                            if asignatura.area.docentes.filter(id=docente_id).exists():
                                asignaturas_filtradas.append(asignatura.id)
                        else:
                            if asignatura.docentes.filter(id=docente_id).exists():
                                asignaturas_filtradas.append(asignatura.id)
                    
                    asignaturas = asignaturas.filter(id__in=asignaturas_filtradas)
                except ValueError:
                    return JsonResponse({"mensaje": "ID de docente inválido"}, status=400)
            
            # Formatear respuesta
            resultado = []
            for asignatura in asignaturas:
                # Obtener docentes activos en el periodo
                if asignatura.usar_docentes_area:
                    docentes_ids = asignatura.area.docentes.values_list('id', flat=True)
                else:
                    docentes_ids = asignatura.docentes.values_list('id', flat=True)
                
                # Filtrar solo docentes activos en el periodo
                docentes_activos = UsuarioPeriodo.objects.filter(
                    usuario_id__in=docentes_ids,
                    periodo=periodo_activo,
                    rol="Docente"
                ).select_related('usuario')
                
                docentes_info = [{
                    'id': dp.usuario.id,
                     'nombre_usuario': dp.usuario.nombre_usuario,
                    'correo': dp.usuario.correo,
                    'subtipo_docente': dp.subtipo_docente
                } for dp in docentes_activos]
                
                resultado.append({
                    "id": asignatura.id,
                    "nombre": asignatura.nombre,
                    "area": {
                        "id": asignatura.area.id,
                        "nombre": asignatura.area.nombre
                    },
                    "semestre": asignatura.semestre,
                    "semestre_display": asignatura.get_semestre_display(),
                    "usar_docentes_area": asignatura.usar_docentes_area,
                    "docentes": docentes_info,
                    "director_creador": asignatura.director_creador.correo,
                    "subtipo_director": asignatura.subtipo_director,
                    "periodo": {
                        "id": asignatura.periodo.id,
                        "codigo": asignatura.periodo.codigo
                    }
                })
            
            return JsonResponse({
                "asignaturas": resultado,
                "periodo_activo": periodo_activo.codigo
            })
            
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_asignatura(request, asignatura_id):
    """Obtiene, actualiza o elimina una asignatura específica - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.user.rol not in ["Administrador", "Director", "Docente"]:
        return JsonResponse({"mensaje": "No tiene permisos para gestionar asignaturas"}, status=403)
    
    try:
        asignatura = Asignatura.objects.get(id=asignatura_id)
        
        # Validar periodo activo
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response
        
        if asignatura.periodo != periodo_activo:
            return JsonResponse({
                "mensaje": "Esta asignatura no pertenece al periodo activo"
            }, status=400)
        
        # Verificar permisos para directores
        if request.user.rol == "Director":
            try:
                usuario_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                if asignatura.subtipo_director != usuario_periodo.subtipo_director:
                    return JsonResponse({"mensaje": "No tiene acceso a esta asignatura"}, status=403)
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "No está registrado como Director en el periodo activo"
                }, status=400)
            
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Asignatura no encontrada"}, status=404)
    
    # GET: Obtener detalle
    if request.method == "GET":
        # Obtener docentes activos
        if asignatura.usar_docentes_area:
            docentes_ids = asignatura.area.docentes.values_list('id', flat=True)
        else:
            docentes_ids = asignatura.docentes.values_list('id', flat=True)
        
        docentes_activos = UsuarioPeriodo.objects.filter(
            usuario_id__in=docentes_ids,
            periodo=periodo_activo,
            rol="Docente"
        ).select_related('usuario')
        
        docentes_info = [{
            'id': dp.usuario.id,
            'nombre_usuario': dp.usuario.nombre_usuario,
            'correo': dp.usuario.correo,
            'subtipo_docente': dp.subtipo_docente
        } for dp in docentes_activos]
            
        data = {
            "id": asignatura.id,
            "nombre": asignatura.nombre,
            "area": {
                "id": asignatura.area.id,
                "nombre": asignatura.area.nombre
            },
            "semestre": asignatura.semestre,
            "semestre_display": asignatura.get_semestre_display(),
            "usar_docentes_area": asignatura.usar_docentes_area,
            "docentes": docentes_info,
            "director_creador": asignatura.director_creador.correo,
            "subtipo_director": asignatura.subtipo_director
        }
        return JsonResponse(data)
    
    # PUT: Actualizar
    elif request.method == "PUT":
        if not (request.user.rol == "Administrador" or 
                (request.user.rol == "Director" and 
                 UsuarioPeriodo.objects.filter(
                     usuario=request.user,
                     periodo=periodo_activo,
                     subtipo_director=asignatura.subtipo_director
                 ).exists())):
            return JsonResponse({"mensaje": "No tiene permisos para editar esta asignatura"}, status=403)
        
        try:
            data = json.loads(request.body)
            
            if "nombre" in data:
                asignatura.nombre = data["nombre"]
            
            if "area" in data:
                area_nombre = data["area"]
                
                if request.user.rol == "Director":
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    try:
                        area = Area.objects.get(
                            nombre=area_nombre,
                            subtipo_director=usuario_periodo.subtipo_director,
                            periodo=periodo_activo
                        )
                    except ObjectDoesNotExist:
                        area = Area.objects.create(
                            nombre=area_nombre,
                            director_creador=request.user,
                            subtipo_director=usuario_periodo.subtipo_director,
                            periodo=periodo_activo
                        )
                else:
                    try:
                        area = Area.objects.get(nombre=area_nombre, periodo=periodo_activo)
                    except ObjectDoesNotExist:
                        area = Area.objects.create(
                            nombre=area_nombre,
                            director_creador=request.user,
                            subtipo_director="Administración",
                            periodo=periodo_activo
                        )
                        
                asignatura.area = area
            
            if "semestre" in data:
                semestres_validos = [choice[0] for choice in Asignatura.SEMESTRES]
                if data["semestre"] not in semestres_validos:
                    return JsonResponse({
                        "mensaje": f"Semestre no válido. Opciones válidas: {', '.join(semestres_validos)}"
                    }, status=400)
                asignatura.semestre = data["semestre"]
            
            if "usar_docentes_area" in data:
                asignatura.usar_docentes_area = bool(data["usar_docentes_area"])
            
            if not asignatura.usar_docentes_area and "docentes" in data and isinstance(data["docentes"], list):
                asignatura.docentes.clear()
                for correo_docente in data["docentes"]:
                    try:
                        docente = Usuario.objects.get(correo=correo_docente)
                        if UsuarioPeriodo.objects.filter(
                            usuario=docente,
                            periodo=periodo_activo,
                            rol="Docente"
                        ).exists():
                            asignatura.docentes.add(docente)
                    except ObjectDoesNotExist:
                        pass
            
            asignatura.save()
            return JsonResponse({"mensaje": "Asignatura actualizada exitosamente"})
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # DELETE: Eliminar
    elif request.method == "DELETE":
        if not (request.user.rol == "Administrador" or 
                (request.user.rol == "Director" and 
                 UsuarioPeriodo.objects.filter(
                     usuario=request.user,
                     periodo=periodo_activo,
                     subtipo_director=asignatura.subtipo_director
                 ).exists())):
            return JsonResponse({"mensaje": "No tiene permisos para eliminar esta asignatura"}, status=403)
        
        asignatura.delete()
        return JsonResponse({"mensaje": "Asignatura eliminada exitosamente"})
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)



@csrf_exempt
def listar_areas(request):
    """Lista todas las áreas disponibles - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.method != "GET":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)
    
    try:
        # Validar periodo activo
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response
        
        # Si es director, mostrar solo áreas de su subtipo en el periodo activo
        if request.user.rol == "Director":
            try:
                usuario_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                areas = Area.objects.filter(
                    subtipo_director=usuario_periodo.subtipo_director,
                    periodo=periodo_activo
                ).order_by('nombre')
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "No está registrado como Director en el periodo activo"
                }, status=400)
        else:
            areas = Area.objects.filter(periodo=periodo_activo).order_by('nombre')
        
        resultado = []
        for area in areas:
            num_asignaturas = area.asignaturas.count()
            
            # Filtrar docentes activos en el periodo
            docentes_periodo = []
            for docente in area.docentes.all():
                try:
                    docente_periodo = UsuarioPeriodo.objects.get(
                        usuario=docente,
                        periodo=periodo_activo,
                        rol="Docente"
                    )
                    docentes_periodo.append({
                        'id': docente.id,
                        'nombre_usuario': docente.nombre_usuario,
                        'correo': docente.correo,
                        'subtipo_docente': docente_periodo.subtipo_docente
                    })
                except UsuarioPeriodo.DoesNotExist:
                    continue
            
            resultado.append({
                "id": area.id,
                "nombre": area.nombre,
                "num_asignaturas": num_asignaturas,
                "director_creador": area.director_creador.correo,
                "subtipo_director": area.subtipo_director,
                "docentes": docentes_periodo,
                "asignaturas_ejemplo": list(area.asignaturas.values('id', 'nombre')[:3])
            })
        
        return JsonResponse({"areas": resultado, "periodo_activo": periodo_activo.codigo})
        
    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
@csrf_exempt
def detalle_area(request, area_id):
    """Obtiene, actualiza o elimina un área específica - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No tiene permisos para gestionar áreas"}, status=403)
    
    try:
        area = Area.objects.get(id=area_id)
        
        # Validar que el área pertenezca al periodo activo
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response
        
        if area.periodo != periodo_activo:
            return JsonResponse({
                "mensaje": "Esta área no pertenece al periodo activo"
            }, status=400)
        
        # Si es director, verificar que el área pertenece a su subtipo
        if request.user.rol == "Director":
            try:
                usuario_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                if area.subtipo_director != usuario_periodo.subtipo_director:
                    return JsonResponse({"mensaje": "No tiene acceso a esta área"}, status=403)
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "No está registrado como Director en el periodo activo"
                }, status=400)
            
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Área no encontrada"}, status=404)
    
    # GET: Obtener detalle de un área
    if request.method == "GET":
        # Filtrar docentes activos en el periodo
        docentes_periodo = []
        for docente in area.docentes.all():
            try:
                docente_periodo = UsuarioPeriodo.objects.get(
                    usuario=docente,
                    periodo=periodo_activo,
                    rol="Docente"
                )
                docentes_periodo.append({
                    'id': docente.id,
                    'correo': docente.correo,
                    'nombre_usuario': docente.nombre_usuario,
                    'subtipo_docente': docente_periodo.subtipo_docente
                })
            except UsuarioPeriodo.DoesNotExist:
                continue
        
        data = {
            "id": area.id,
            "nombre": area.nombre,
            "director_creador": area.director_creador.correo,
            "subtipo_director": area.subtipo_director,
            "num_asignaturas": area.asignaturas.count(),
            "docentes": docentes_periodo,
            "asignaturas": list(area.asignaturas.values('id', 'nombre', 'semestre', 'usar_docentes_area'))
        }
        return JsonResponse(data)
    
    # PUT: Actualizar un área
    elif request.method == "PUT":
        if not (request.user.rol == "Administrador" or 
                (request.user.rol == "Director" and 
                 UsuarioPeriodo.objects.filter(
                     usuario=request.user,
                     periodo=periodo_activo,
                     subtipo_director=area.subtipo_director
                 ).exists())):
            return JsonResponse({"mensaje": "No tiene permisos para editar esta área"}, status=403)
            
        try:
            data = json.loads(request.body)
            
            if "nombre" in data:
                if Area.objects.filter(
                    nombre=data["nombre"],
                    periodo=periodo_activo
                ).exclude(id=area_id).exists():
                    return JsonResponse({"mensaje": "Ya existe un área con ese nombre en el periodo activo"}, status=400)
                area.nombre = data["nombre"]
            
            # Actualizar docentes
            if "docentes" in data and isinstance(data["docentes"], list):
                if len(data["docentes"]) == 0:
                    return JsonResponse({"mensaje": "Se requiere asignar al menos un docente al área"}, status=400)
                
                area.docentes.clear()
                docentes_no_encontrados = []
                docentes_encontrados = []
                
                # Obtener subtipo del director actual
                if request.user.rol == "Director":
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    subtipo_director = usuario_periodo.subtipo_director
                else:
                    subtipo_director = None
                
                for correo_docente in data["docentes"]:
                    try:
                        docente = Usuario.objects.get(correo__iexact=correo_docente)
                        
                        # Verificar que sea docente en el periodo activo
                        try:
                            docente_periodo = UsuarioPeriodo.objects.get(
                                usuario=docente,
                                periodo=periodo_activo,
                                rol="Docente"
                            )
                        except UsuarioPeriodo.DoesNotExist:
                            docentes_no_encontrados.append(f"{correo_docente} (no es docente en el periodo activo)")
                            continue
                        
                        # Verificar departamento si es director
                        if request.user.rol == "Director":
                            dept_docente = docente_periodo.subtipo_docente.replace("Docente de ", "").replace("Docente del ", "").strip()
                            dept_director = subtipo_director.replace("Director de ", "").replace("Director del ", "").strip()
                            
                            if dept_docente != dept_director:
                                docentes_no_encontrados.append(f"{correo_docente} (no es de tu departamento)")
                                continue
                        
                        area.docentes.add(docente)
                        docentes_encontrados.append(correo_docente)
                        
                    except ObjectDoesNotExist:
                        docentes_no_encontrados.append(correo_docente)
                    except Exception as e:
                        docentes_no_encontrados.append(f"{correo_docente} (error: {str(e)})")
                
                if not docentes_encontrados:
                    return JsonResponse({
                        "mensaje": "No se pudo actualizar el área porque no se encontraron docentes válidos",
                        "docentes_no_encontrados": docentes_no_encontrados
                    }, status=400)
            
            area.save()
            
            # Obtener docentes actualizados
            docentes_periodo = []
            for docente in area.docentes.all():
                try:
                    docente_periodo = UsuarioPeriodo.objects.get(
                        usuario=docente,
                        periodo=periodo_activo,
                        rol="Docente"
                    )
                    docentes_periodo.append({
                        'id': docente.id,
                        'correo': docente.correo,
                        'nombre_usuario': docente.nombre_usuario,
                        'subtipo_docente': docente_periodo.subtipo_docente
                    })
                except UsuarioPeriodo.DoesNotExist:
                    continue
            
            response_data = {
                "mensaje": "Área actualizada exitosamente",
                "id": area.id,
                "nombre": area.nombre,
                "docentes": docentes_periodo,
                "docentes_encontrados": docentes_encontrados if 'docentes_encontrados' in locals() else []
            }
            
            if 'docentes_no_encontrados' in locals() and docentes_no_encontrados:
                response_data["advertencia"] = f"No se encontraron los siguientes docentes: {', '.join(docentes_no_encontrados)}"
            
            return JsonResponse(response_data)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # DELETE: Eliminar un área
    elif request.method == "DELETE":
        if not (request.user.rol == "Administrador" or 
                (request.user.rol == "Director" and 
                 UsuarioPeriodo.objects.filter(
                     usuario=request.user,
                     periodo=periodo_activo,
                     subtipo_director=area.subtipo_director
                 ).exists())):
            return JsonResponse({"mensaje": "No tiene permisos para eliminar esta área"}, status=403)
            
        if area.asignaturas.exists():
            return JsonResponse({
                "mensaje": "No se puede eliminar el área porque tiene asignaturas asociadas",
                "num_asignaturas": area.asignaturas.count(),
                "asignaturas": list(area.asignaturas.values('id', 'nombre')[:5])
            }, status=400)
        
        area.delete()
        return JsonResponse({"mensaje": "Área eliminada exitosamente"})
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def listar_docentes_por_subtipo(request):
    """Lista los docentes DEL PERIODO ACTIVO filtrados por el subtipo del director actual"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.method != "GET":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)
    
    try:
        # Validar periodo activo
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response
        
        # Si es director, mostrar solo docentes de su mismo subtipo
        if request.user.rol == "Director":
            try:
                director_periodo = UsuarioPeriodo.objects.get(
                    usuario=request.user,
                    periodo=periodo_activo
                )
                subtipo_director = director_periodo.subtipo_director
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "mensaje": "El director no está registrado en el periodo activo"
                }, status=400)
            
            # Mapeo de subtipos
            mapeo_subtipos = {
                "Director de Ing.Sistemas": "Docente de Ing.Sistemas",
                "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
                "Director de Humanidades": "Docente de Humanidades",
                "Director de Idiomas": "Docente de Idiomas",
                "Director de Ciencias Básicas": "Docente de Ciencias Básicas"
            }
            
            subtipo_docente_correspondiente = mapeo_subtipos.get(subtipo_director)
            
            if not subtipo_docente_correspondiente:
                return JsonResponse({
                    "mensaje": f"Subtipo de director no reconocido: {subtipo_director}"
                }, status=400)
            
            # Obtener docentes del periodo activo con el subtipo correspondiente
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo_activo,
                rol="Docente",
                subtipo_docente=subtipo_docente_correspondiente,
                activo=True
            ).select_related('usuario').order_by('usuario__nombre_usuario')
            
        else:
            # Para administradores, mostrar todos los docentes del periodo activo
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo_activo,
                rol="Docente",
                activo=True
            ).select_related('usuario').order_by('usuario__nombre_usuario')
        
        # Construir la respuesta
        resultado = []
        for up in usuarios_periodo:
            resultado.append({
                'id': up.usuario.id,
                'nombre': up.usuario.nombre_usuario,
                'correo': up.usuario.correo,
                'subtipo_docente': up.subtipo_docente,
                'periodo': periodo_activo.codigo
            })
        
        return JsonResponse(resultado, safe=False)
        
    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

# Esta función adicional puede ayudar a listar docentes por área
@csrf_exempt
def listar_docentes_por_area(request, area_id):
    """Lista los docentes asociados a un área específica - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.method != "GET":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)
    
    try:
        # Validar periodo activo
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response
        
        # Obtener el área
        try:
            area = Area.objects.get(id=area_id)
            
            # Verificar que el área pertenezca al periodo activo
            if area.periodo != periodo_activo:
                return JsonResponse({
                    "mensaje": "Esta área no pertenece al periodo activo"
                }, status=400)
            
            # Si es director, verificar que el área pertenece a su subtipo
            if request.user.rol == "Director":
                try:
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    if area.subtipo_director != usuario_periodo.subtipo_director:
                        return JsonResponse({"mensaje": "No tiene acceso a esta área"}, status=403)
                except UsuarioPeriodo.DoesNotExist:
                    return JsonResponse({
                        "mensaje": "No está registrado como Director en el periodo activo"
                    }, status=400)
                
        except ObjectDoesNotExist:
            return JsonResponse({"mensaje": "Área no encontrada"}, status=404)
        
        # Obtener los docentes del área que estén activos en el periodo
        docentes_periodo = []
        for docente in area.docentes.all().order_by('nombre_usuario'):
            try:
                docente_periodo = UsuarioPeriodo.objects.get(
                    usuario=docente,
                    periodo=periodo_activo,
                    rol="Docente"
                )
                docentes_periodo.append({
                    'id': docente.id,
                    'nombre': docente.nombre_usuario,
                    'correo': docente.correo,
                    'subtipo_docente': docente_periodo.subtipo_docente
                })
            except UsuarioPeriodo.DoesNotExist:
                continue
        
        return JsonResponse({
            "area": area.nombre,
            "periodo": periodo_activo.codigo,
            "docentes": docentes_periodo
        })
        
    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
@csrf_exempt
def gestionar_area(request):
    """Crea o lista áreas con sus docentes asociados - SOLO PERIODO ACTIVO"""
    
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
    
    if request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No tiene permisos para gestionar áreas"}, status=403)
    
    # POST: Crear una nueva área
    if request.method == "POST":
        try:
            data = json.loads(request.body)
            
            if "nombre" not in data:
                return JsonResponse({"mensaje": "El nombre del área es requerido"}, status=400)
                
            if "docentes" not in data or not isinstance(data["docentes"], list) or len(data["docentes"]) == 0:
                return JsonResponse({"mensaje": "Se requiere asignar al menos un docente al área"}, status=400)
            
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo_director del usuario en el periodo activo
            if request.user.rol == "Director":
                try:
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    subtipo_director = usuario_periodo.subtipo_director
                except UsuarioPeriodo.DoesNotExist:
                    return JsonResponse({
                        "mensaje": "No está registrado como Director en el periodo activo"
                    }, status=400)
            else:
                subtipo_director = "Administración"
            
            # Verificar si ya existe un área con ese nombre en el periodo activo
            if Area.objects.filter(
                nombre=data["nombre"], 
                periodo=periodo_activo,
                subtipo_director=subtipo_director
            ).exists():
                return JsonResponse({
                    "mensaje": "Ya existe un área con ese nombre en el periodo activo"
                }, status=400)
            
            # Crear el área
            nueva_area = Area(
                nombre=data["nombre"],
                director_creador=request.user,
                subtipo_director=subtipo_director,
                periodo=periodo_activo
            )
            nueva_area.save()
            
            # Agregar docentes
            docentes_no_encontrados = []
            docentes_encontrados = []
            
            for correo_docente in data["docentes"]:
                try:
                    # Buscar usuario
                    docente = Usuario.objects.get(correo__iexact=correo_docente)
                    
                    # Verificar que sea docente en el periodo activo
                    try:
                        docente_periodo = UsuarioPeriodo.objects.get(
                            usuario=docente,
                            periodo=periodo_activo,
                            rol="Docente"
                        )
                    except UsuarioPeriodo.DoesNotExist:
                        docentes_no_encontrados.append(f"{correo_docente} (no es docente en el periodo activo)")
                        continue
                    
                    # Si es director, verificar departamento
                    if request.user.rol == "Director":
                        departamento_docente = docente_periodo.subtipo_docente.replace("Docente de ", "").replace("Docente del ", "").strip()
                        departamento_director = subtipo_director.replace("Director de ", "").replace("Director del ", "").strip()
                        
                        if departamento_docente != departamento_director:
                            docentes_no_encontrados.append(f"{correo_docente} (no es de tu departamento)")
                            continue
                    
                    # Agregar docente
                    nueva_area.docentes.add(docente)
                    docentes_encontrados.append(correo_docente)
                    
                except ObjectDoesNotExist:
                    docentes_no_encontrados.append(correo_docente)
                except Exception as e:
                    docentes_no_encontrados.append(f"{correo_docente} (error: {str(e)})")
            
            # Verificar que al menos se haya agregado un docente
            if not docentes_encontrados:
                nueva_area.delete()
                return JsonResponse({
                    "mensaje": "No se pudo crear el área porque no se encontraron docentes válidos",
                    "docentes_no_encontrados": docentes_no_encontrados
                }, status=400)
            
            response_data = {
                "mensaje": "Área creada exitosamente",
                "id": nueva_area.id,
                "nombre": nueva_area.nombre,
                "director_creador": nueva_area.director_creador.correo,
                "subtipo_director": nueva_area.subtipo_director,
                "periodo": {
                    "id": nueva_area.periodo.id,
                    "codigo": nueva_area.periodo.codigo
                },
                "docentes": list(nueva_area.docentes.values('id', 'correo')),
                "docentes_encontrados": docentes_encontrados
            }
            
            if docentes_no_encontrados:
                response_data["advertencia"] = f"No se encontraron los siguientes docentes: {', '.join(docentes_no_encontrados)}"
            
            return JsonResponse(response_data, status=201)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    # GET: Listar todas las áreas del periodo activo
    elif request.method == "GET":
        try:
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Obtener subtipo_director del usuario en el periodo activo
            if request.user.rol == "Director":
                try:
                    usuario_periodo = UsuarioPeriodo.objects.get(
                        usuario=request.user,
                        periodo=periodo_activo
                    )
                    subtipo_director = usuario_periodo.subtipo_director
                    areas = Area.objects.filter(
                        subtipo_director=subtipo_director,
                        periodo=periodo_activo
                    ).order_by('nombre')
                except UsuarioPeriodo.DoesNotExist:
                    return JsonResponse({
                        "mensaje": "No está registrado como Director en el periodo activo"
                    }, status=400)
            else:
                areas = Area.objects.filter(periodo=periodo_activo).order_by('nombre')
            
            # Formatear la respuesta
            resultado = []
            for area in areas:
                # Filtrar docentes que estén activos en el periodo
                docentes_periodo = []
                for docente in area.docentes.all():
                    try:
                        docente_periodo = UsuarioPeriodo.objects.get(
                            usuario=docente,
                            periodo=periodo_activo,
                            rol="Docente"
                        )
                        docentes_periodo.append({
                            'id': docente.id,
                            'correo': docente.correo,
                            'nombre_usuario': docente.nombre_usuario,
                            'subtipo_docente': docente_periodo.subtipo_docente
                        })
                    except UsuarioPeriodo.DoesNotExist:
                        continue
                
                resultado.append({
                    "id": area.id,
                    "nombre": area.nombre,
                    "director_creador": area.director_creador.correo,
                    "subtipo_director": area.subtipo_director,
                    "periodo": {
                        "id": area.periodo.id,
                        "codigo": area.periodo.codigo
                    },
                    "num_asignaturas": area.asignaturas.count(),
                    "docentes": docentes_periodo
                })
            
            return JsonResponse({
                "areas": resultado, 
                "periodo_activo": periodo_activo.codigo
            })
            
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)



@csrf_exempt
def obtener_asignaturas_docente(request):
    """
    Obtiene las asignaturas asignadas a un docente en el periodo activo,
    ya sea directamente o a través de las áreas a las que pertenece.
    """
    if request.method == "GET":
        try:
            usuario = request.user
            
            if not usuario.is_authenticated:
                return JsonResponse({"error": "Usuario no autenticado"}, status=401)
            
            # Validar periodo activo
            periodo_activo, error_response = validar_periodo_activo()
            if error_response:
                return error_response
            
            # Verificar que el usuario sea docente en el periodo activo
            try:
                usuario_periodo = UsuarioPeriodo.objects.get(
                    usuario=usuario,
                    periodo=periodo_activo,
                    rol="Docente"
                )
            except UsuarioPeriodo.DoesNotExist:
                return JsonResponse({
                    "error": "No está registrado como docente en el periodo activo"
                }, status=403)
            
            # Asignaturas directamente asignadas al docente en el periodo activo
            asignaturas_directas = Asignatura.objects.filter(
                docentes=usuario,
                periodo=periodo_activo
            )
            
            # Asignaturas asignadas a través de áreas en el periodo activo
            areas_docente = Area.objects.filter(
                docentes=usuario,
                periodo=periodo_activo
            )
            asignaturas_areas = Asignatura.objects.filter(
                area__in=areas_docente,
                usar_docentes_area=True,
                periodo=periodo_activo
            )
            
            # Combinar y eliminar duplicados
            todas_asignaturas = asignaturas_directas.union(asignaturas_areas)
            
            # Preparar la respuesta
            asignaturas_data = []
            for asignatura in todas_asignaturas:
                area_data = {
                    "id": asignatura.area.id,
                    "nombre": asignatura.area.nombre,
                    "subtipo_director": asignatura.area.subtipo_director
                }
                
                asignaturas_data.append({
                    "id": asignatura.id,
                    "nombre": asignatura.nombre,
                    "semestre": asignatura.get_semestre_display(),
                    "area": area_data,
                    "asignado_directamente": asignatura in asignaturas_directas,
                    "periodo": {
                        "id": periodo_activo.id,
                        "codigo": periodo_activo.codigo
                    }
                })
            
            return JsonResponse({
                "asignaturas": asignaturas_data,
                "periodo_activo": periodo_activo.codigo
            }, status=200)
            
        except Exception as e:
            return JsonResponse({"error": str(e)}, status=500)
    
    return JsonResponse({"error": "Método no permitido"}, status=405)

def verificar_y_actualizar_periodos():
    """
    Función auxiliar para verificar y actualizar automáticamente el estado de los periodos
    basándose en sus fechas de finalización.
    """
    fecha_actual = timezone.now().date()
    
    # Desactivar periodos que ya finalizaron y están activos
    periodos_finalizados = Periodo.objects.filter(
        activo=True,
        fecha_fin__lt=fecha_actual
    )
    
    for periodo in periodos_finalizados:
        periodo.activo = False
        periodo.save()

def verificar_unicidad_periodo_activo(periodo_id_excluir=None):
    """
    Verifica que solo haya un periodo activo en el sistema.
    Opcionalmente excluye un periodo específico de la verificación.
    """
    query = Periodo.objects.filter(activo=True)
    if periodo_id_excluir:
        query = query.exclude(id=periodo_id_excluir)
    
    return query.count()

@csrf_exempt
def listar_periodos(request):
    """Obtiene todos los periodos académicos"""
    if request.method == "GET":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)
        
        verificar_y_actualizar_periodos()
        
        periodos = Periodo.objects.all().order_by('-codigo')
        data = []
        
        fecha_actual = datetime.now().date()
        periodo_activo = Periodo.objects.filter(
            activo=True, 
            fecha_inicio__lte=fecha_actual, 
            fecha_fin__gte=fecha_actual
        ).first()
        
        for periodo in periodos:
            es_editable = True
            if periodo_activo and periodo.id != periodo_activo.id:
                es_editable = False
                
            data.append({
                "id": periodo.id,
                "codigo": periodo.codigo,
                "fecha_inicio": periodo.fecha_inicio,
                "fecha_fin": periodo.fecha_fin,
                "activo": periodo.activo,
                "editable": es_editable
            })
        
        return JsonResponse(data, safe=False)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def crear_periodo(request):
    """Crea un nuevo periodo académico"""
    if request.method == "POST":
        if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
            return JsonResponse({"mensaje": "No autorizado"}, status=403)

        verificar_y_actualizar_periodos()

        periodo_activo = Periodo.objects.filter(activo=True).first()
        
        if periodo_activo:
            return JsonResponse({
                "mensaje": "No se puede crear un nuevo periodo mientras exista un periodo activo en el sistema",
                "periodo_vigente": {
                    "codigo": periodo_activo.codigo,
                    "fecha_inicio": periodo_activo.fecha_inicio,
                    "fecha_fin": periodo_activo.fecha_fin,
                    "activo": periodo_activo.activo
                }
            }, status=400)

        try:
            data = json.loads(request.body)

            if not data.get("activo", True):
                return JsonResponse({
                    "mensaje": "No se puede crear un periodo inactivo. El periodo debe estar activo al crearlo."
                }, status=400)

            fecha_inicio = data.get("fecha_inicio")
            fecha_fin = data.get("fecha_fin")

            if not fecha_inicio or not fecha_fin:
                return JsonResponse({"mensaje": "Las fechas de inicio y fin son obligatorias"}, status=400)

            fecha_inicio_obj = datetime.strptime(fecha_inicio, "%Y-%m-%d").date()
            fecha_fin_obj = datetime.strptime(fecha_fin, "%Y-%m-%d").date()

            año_actual = datetime.now().year
            fecha_actual = datetime.now().date()

            if fecha_inicio_obj.year != fecha_fin_obj.year:
                return JsonResponse({
                    "mensaje": "Las fechas de inicio y fin deben pertenecer al mismo año académico"
                }, status=400)

            if fecha_inicio_obj.year != año_actual or fecha_fin_obj.year != año_actual:
                return JsonResponse({
                    "mensaje": "Las fechas de inicio y fin deben ser del año actual"
                }, status=400)

            if fecha_inicio_obj < fecha_actual or fecha_fin_obj < fecha_actual:
                return JsonResponse({
                    "mensaje": "Las fechas de inicio y fin no pueden ser anteriores a la fecha actual"
                }, status=400)

            if fecha_inicio_obj.month <= 6 and fecha_fin_obj.month <= 6:
                semestre = 1
            else:
                semestre = 2

            codigo_generado = f"{año_actual}-{semestre}"

            codigo_proporcionado = data.get("codigo", "")
            if codigo_proporcionado and codigo_proporcionado != codigo_generado:
                return JsonResponse({
                    "mensaje": f"El código debe ser {codigo_generado} basado en las fechas proporcionadas",
                    "codigo_sugerido": codigo_generado
                }, status=400)

            codigo_final = codigo_proporcionado if codigo_proporcionado else codigo_generado

            if Periodo.objects.filter(codigo=codigo_final).exists():
                return JsonResponse({
                    "mensaje": f"Ya existe un periodo con el código {codigo_final}, puedes editarlo"
                }, status=400)

            nuevo_periodo = Periodo(
                codigo=codigo_final,
                fecha_inicio=fecha_inicio_obj,
                fecha_fin=fecha_fin_obj,
                activo=data.get("activo", True)
            )
            nuevo_periodo.save()
            
            usuarios_sin_periodo = Usuario.objects.filter(periodos__isnull=True)
            for usuario in usuarios_sin_periodo:
                # Crear UsuarioPeriodo explícitamente con el rol del usuario
                UsuarioPeriodo.objects.create(
                    usuario=usuario,
                    periodo=nuevo_periodo,
                    rol=usuario.rol  # ⭐ Usar el rol del modelo Usuario
                )

            return JsonResponse({
                "mensaje": "Periodo creado exitosamente",
                "id": nuevo_periodo.id
            }, status=201)

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_periodo(request, periodo_id):
    """Obtiene, actualiza o elimina un periodo específico"""
    if not request.user.is_authenticated or request.user.rol not in ["Administrador", "Director"]:
        return JsonResponse({"mensaje": "No autorizado"}, status=403)
    
    try:
        periodo = Periodo.objects.get(id=periodo_id)
    except ObjectDoesNotExist:
        return JsonResponse({"mensaje": "Periodo no encontrado"}, status=404)
    
    if request.method == "GET":
        verificar_y_actualizar_periodos()
        periodo.refresh_from_db()
        
        data = {
            "id": periodo.id,
            "codigo": periodo.codigo,
            "fecha_inicio": periodo.fecha_inicio,
            "fecha_fin": periodo.fecha_fin,
            "activo": periodo.activo
        }
        return JsonResponse(data)
    
    elif request.method == "PUT":
        try:
            data = json.loads(request.body)
            fecha_actual = datetime.now().date()
            año_actual = fecha_actual.year
            
            verificar_y_actualizar_periodos()
            periodo.refresh_from_db()
            
            año_periodo = int(periodo.codigo.split('-')[0])
            if año_periodo < año_actual:
                return JsonResponse({
                    "mensaje": f"No se puede editar un periodo del año {año_periodo}. Solo se pueden editar periodos del año actual ({año_actual})."
                }, status=400)
            
            cambios_realizados = False
            
            solo_cambio_estado = "activo" in data and (
                len(data) == 1 or 
                (len(data) > 1 and 
                (("fecha_inicio" not in data or data["fecha_inicio"] == periodo.fecha_inicio.strftime("%Y-%m-%d")) and
                ("fecha_fin" not in data or data["fecha_fin"] == periodo.fecha_fin.strftime("%Y-%m-%d"))))
            )
            
            nueva_fecha_inicio = periodo.fecha_inicio
            nueva_fecha_fin = periodo.fecha_fin
            nuevo_estado_activo = periodo.activo
            
            if "codigo" in data:
                codigo = data["codigo"]
                if not re.match(r"^\d{4}-[12]$", codigo):
                    return JsonResponse({"mensaje": "El código debe tener el formato AAAA-S donde S es 1 o 2"}, status=400)
                
                if Periodo.objects.filter(codigo=codigo).exclude(id=periodo_id).exists():
                    return JsonResponse({"mensaje": f"Ya existe un periodo con el código {codigo}"}, status=400)
                
                año_codigo = int(codigo.split('-')[0])
                if año_codigo != año_actual:
                    return JsonResponse({
                        "mensaje": f"El código debe ser del año actual ({año_actual})"
                    }, status=400)
                
                if periodo.codigo != codigo:
                    periodo.codigo = codigo
                    cambios_realizados = True
            
            if "fecha_inicio" in data:
                fecha_inicio_obj = datetime.strptime(data["fecha_inicio"], "%Y-%m-%d").date()
                nueva_fecha_inicio = fecha_inicio_obj
                
                if not solo_cambio_estado and periodo.fecha_inicio != fecha_inicio_obj:
                    if fecha_inicio_obj.year != año_actual or fecha_inicio_obj < fecha_actual:
                        return JsonResponse({
                            "mensaje": "La fecha de inicio debe ser del año actual y no puede ser anterior a la fecha actual"
                        }, status=400)
                
                if periodo.fecha_inicio != fecha_inicio_obj:
                    periodo.fecha_inicio = fecha_inicio_obj
                    cambios_realizados = True
            
            if "fecha_fin" in data:
                fecha_fin_obj = datetime.strptime(data["fecha_fin"], "%Y-%m-%d").date()
                nueva_fecha_fin = fecha_fin_obj
                
                if not solo_cambio_estado and periodo.fecha_fin != fecha_fin_obj:
                    if fecha_fin_obj.year != año_actual or fecha_fin_obj < fecha_actual:
                        return JsonResponse({
                            "mensaje": "La fecha de fin debe ser del año actual y no puede ser anterior a la fecha actual"
                        }, status=400)
                    
                    if nueva_fecha_fin < nueva_fecha_inicio:
                        return JsonResponse({
                            "mensaje": "La fecha de fin debe ser posterior a la fecha de inicio"
                        }, status=400)
                
                if periodo.fecha_fin != fecha_fin_obj:
                    periodo.fecha_fin = fecha_fin_obj
                    cambios_realizados = True
            
            if "activo" in data:
                nuevo_estado_activo = data["activo"]
                
                if (not periodo.activo and 
                    nueva_fecha_fin > fecha_actual and 
                    ("fecha_fin" in data and nueva_fecha_fin != periodo.fecha_fin)):
                    nuevo_estado_activo = True
                    cambios_realizados = True
                
                if nuevo_estado_activo and not periodo.activo:
                    if verificar_unicidad_periodo_activo(periodo_id) > 0:
                        periodo_activo_existente = Periodo.objects.filter(
                            activo=True
                        ).exclude(id=periodo_id).first()
                        
                        return JsonResponse({
                            "mensaje": "No se puede activar este periodo mientras exista otro periodo activo en el sistema",
                            "periodo_vigente": {
                                "codigo": periodo_activo_existente.codigo,
                                "fecha_inicio": periodo_activo_existente.fecha_inicio,
                                "fecha_fin": periodo_activo_existente.fecha_fin
                            }
                        }, status=400)
                
                if periodo.activo != nuevo_estado_activo:
                    periodo.activo = nuevo_estado_activo
                    cambios_realizados = True
            
            if (not periodo.activo and 
                nueva_fecha_fin > fecha_actual and 
                periodo.fecha_fin < fecha_actual and 
                nueva_fecha_fin != periodo.fecha_fin):
                
                if verificar_unicidad_periodo_activo(periodo_id) == 0:
                    periodo.activo = True
                    cambios_realizados = True
                else:
                    return JsonResponse({
                        "mensaje": "No se puede activar automáticamente este periodo al extender su fecha porque ya existe otro periodo activo en el sistema"
                    }, status=400)
            
            if not cambios_realizados:
                return JsonResponse({"mensaje": "No se ha realizado ninguna modificación"}, status=200)
            
            periodo.save()
            
            mensaje = "Periodo actualizado exitosamente"
            if periodo.activo and nueva_fecha_fin > fecha_actual and not data.get("activo"):
                mensaje += ". El periodo se activó automáticamente al extender su fecha de finalización."
            
            return JsonResponse({"mensaje": mensaje})
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Error en el formato de los datos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    elif request.method == "DELETE":
        try:
            año_actual = datetime.now().year
            año_periodo = int(periodo.codigo.split('-')[0])
            if año_periodo < año_actual:
                return JsonResponse({
                    "mensaje": f"No se puede eliminar un periodo del año {año_periodo}. Solo se pueden eliminar periodos del año actual ({año_actual})."
                }, status=400)
            
            if hasattr(periodo, 'horario_set') and periodo.horario_set.exists():
                return JsonResponse({
                    "mensaje": "No se puede eliminar este periodo porque tiene horarios asociados"
                }, status=400)
            
            fecha_actual = datetime.now().date()
            if periodo.activo and periodo.fecha_fin >= fecha_actual:
                return JsonResponse({
                    "mensaje": "No se puede eliminar un periodo activo en curso. Debe desactivarlo primero."
                }, status=400)
            
            periodo.delete()
            return JsonResponse({"mensaje": "Periodo eliminado exitosamente"})
        except Exception as e:
            return JsonResponse({"mensaje": f"Error al eliminar: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

def periodo_vigente(request):
    hoy = timezone.now().date()
    try:
        periodo = Periodo.objects.filter(fecha_fin__gte=hoy, activo=True).order_by('fecha_inicio').first()
        if periodo:
            return JsonResponse({
                'codigo': periodo.codigo,
                'fecha_inicio': periodo.fecha_inicio.strftime('%Y-%m-%d'),
                'fecha_fin': periodo.fecha_fin.strftime('%Y-%m-%d'),
                'activo': periodo.activo,
                'id': periodo.id
            })
        return JsonResponse({'mensaje': 'No hay periodo vigente'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
    
@csrf_exempt
def verificar_periodo_estudiante(request):
    """Verifica si el estudiante autenticado pertenece al periodo activo"""
    if request.method == 'GET':
        if not request.user.is_authenticated or request.user.rol != 'Estudiante':
            return JsonResponse({'error': 'No autorizado'}, status=403)

        periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()

        if not periodo_activo:
            return JsonResponse({
                'pertenece_periodo_activo': False,
                'mensaje': 'No hay un periodo académico activo actualmente'
            })

        pertenece = UsuarioPeriodo.objects.filter(
            usuario=request.user,
            periodo=periodo_activo,
            activo=True
        ).exists()

        return JsonResponse({
            'pertenece_periodo_activo': pertenece,
            'periodo': periodo_activo.codigo,
            'mensaje': '' if pertenece else f'No estás inscrito en el periodo activo ({periodo_activo.codigo})'
        })

    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def obtener_asignaturas_por_semestre(request):
    """
    Obtiene las asignaturas disponibles.
    - Sin parámetro: devuelve las del semestre del estudiante + lista de todos los semestres.
    - Con ?semestre=N: devuelve asignaturas del semestre N.
    """
    if request.method == 'GET':
        if not request.user.is_authenticated or request.user.rol != 'Estudiante':
            return JsonResponse({'error': 'No autorizado'}, status=403)

        semestre_estudiante = request.user.semestre
        if not semestre_estudiante:
            return JsonResponse({'error': 'Estudiante sin semestre asignado'}, status=400)

        # Semestre solicitado (puede ser diferente al del estudiante)
        semestre_param = request.GET.get('semestre', semestre_estudiante)

        # Obtener el periodo activo para filtrar asignaturas relevantes
        periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()

        # Filtrar asignaturas por semestre solicitado
        qs = Asignatura.objects.filter(semestre=semestre_param)
        if periodo_activo:
            qs = qs.filter(periodo=periodo_activo)

        asignaturas_data = []
        for asignatura in qs:
            asignaturas_data.append({
                'id': asignatura.id,
                'nombre': asignatura.nombre,
                'area': asignatura.area.nombre,
                'semestre': asignatura.get_semestre_display(),
                'semestre_num': asignatura.semestre,
            })

        # Devolver también la lista de semestres disponibles y el semestre propio del estudiante
        SEMESTRES = [
            ('1', 'Primer Semestre'),
            ('2', 'Segundo Semestre'),
            ('3', 'Tercer Semestre'),
            ('4', 'Cuarto Semestre'),
            ('5', 'Quinto Semestre'),
            ('6', 'Sexto Semestre'),
            ('7', 'Séptimo Semestre'),
            ('8', 'Octavo Semestre'),
            ('9', 'Noveno Semestre'),
            ('10', 'Décimo Semestre'),
        ]

        return JsonResponse({
            'asignaturas': asignaturas_data,
            'semestre_estudiante': semestre_estudiante,
            'semestre_seleccionado': semestre_param,
            'semestres_disponibles': [{'valor': v, 'label': l} for v, l in SEMESTRES],
        })

    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def obtener_docentes_por_asignatura(request, asignatura_id):
    """Obtiene los docentes disponibles para una asignatura específica"""
    if request.method == 'GET':
        # Verificar que el usuario sea un estudiante
        if not request.user.is_authenticated or request.user.rol != 'Estudiante':
            return JsonResponse({'error': 'No autorizado'}, status=403)
        
        try:
            # Obtener la asignatura
            asignatura = Asignatura.objects.get(id=asignatura_id)
            
            # Obtener docentes según configuración
            docentes = asignatura.get_docentes()
            
            # Formatear respuesta
            docentes_data = []
            for docente in docentes:
                docentes_data.append({
                    'id': docente.id,
                    'correo': docente.correo,
                    'nombre_usuario': docente.nombre_usuario,
                    'subtipo': docente.subtipo_docente
                })
            
            return JsonResponse({'docentes': docentes_data})
        
        except ObjectDoesNotExist:
            return JsonResponse({'error': 'Asignatura no encontrada'}, status=404)
    
    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def obtener_horarios_disponibles(request, docente_id):
    """
    Obtiene los bloques de horario disponibles para un docente.
    - Asesorías individuales: bloque libre si no hay reserva del mismo estudiante.
    - Asesorías de investigación: bloque libre si no hay reserva de NINGÚN grupo
      (un bloque reservado por cualquier grupo queda bloqueado para los demás).
    """
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    try:
        docente = Usuario.objects.get(id=docente_id, rol='Docente')

        periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()
        if not periodo_activo:
            return JsonResponse({'error': 'No hay periodo académico activo'}, status=400)

        asignatura_id     = request.GET.get('asignatura_id')
        semestre_estudiante = request.user.semestre

        ahora        = timezone.localtime(timezone.now())
        fecha_actual = ahora.date()
        hora_actual  = ahora.time()

        # ── Determinar si la asignatura es de investigación ──────────────────
        es_investigacion = False
        grupo_del_estudiante = None

        if asignatura_id:
            try:
                asignatura_obj = Asignatura.objects.get(
                    id=asignatura_id, periodo=periodo_activo
                )
                es_investigacion = _es_asignatura_investigacion(asignatura_obj)
                if es_investigacion:
                    grupo_del_estudiante = _get_grupo_investigacion(
                        request.user, asignatura_obj, periodo_activo
                    )
            except Asignatura.DoesNotExist:
                pass

        # ── Horarios y bloques ───────────────────────────────────────────────
        horarios_regulares   = Horario.objects.filter(docente=docente, periodo=periodo_activo)
        horarios_adicionales = HorarioAdicional.objects.filter(
            docente=docente, periodo=periodo_activo, activo=True
        )

        bloques_regulares   = BloqueHorario.objects.filter(
            horario__in=horarios_regulares
        ).select_related('horario')

        bloques_adicionales = BloqueHorario.objects.filter(
            horario_adicional__in=horarios_adicionales
        ).select_related('horario_adicional')

        # ── Bloques cancelados ───────────────────────────────────────────────
        cancelaciones_activas = CancelacionBloque.objects.filter(
            docente=docente, periodo=periodo_activo, fecha__gte=fecha_actual
        )
        ids_bloques_cancelados = set()
        for cancelacion in cancelaciones_activas:
            bloques_c = BloqueHorario.objects.filter(
                fecha=cancelacion.fecha,
                hora_inicio__lt=cancelacion.hora_fin,
                hora_fin__gt=cancelacion.hora_inicio,
            ).filter(
                Q(horario__docente=docente) | Q(horario_adicional__docente=docente)
            ).values_list("id", flat=True)
            ids_bloques_cancelados.update(bloques_c)

        bloques_regulares   = bloques_regulares.exclude(id__in=ids_bloques_cancelados)
        bloques_adicionales = bloques_adicionales.exclude(id__in=ids_bloques_cancelados)

        conflictos_horarios = {}
        bloques_data = []

        def _procesar_bloque(bloque, tipo_horario):
            """Evalúa disponibilidad de un bloque y lo agrega a bloques_data."""
            bloque_fecha      = bloque.fecha
            bloque_hora_inicio = bloque.hora_inicio
            bloque_hora_fin   = bloque.hora_fin
            dia = (
                bloque.horario_adicional.dia
                if tipo_horario == 'adicional'
                else bloque.horario.dia
            )

            if not (
                bloque_fecha > fecha_actual
                or (bloque_fecha == fecha_actual and bloque_hora_inicio > hora_actual)
            ):
                return

            clave = (bloque_fecha, bloque_hora_inicio, bloque_hora_fin)

            # ── Lógica de disponibilidad ─────────────────────────────────────
            asesorias_en_bloque = Asesoria.objects.filter(
                bloques_horario=bloque, periodo=periodo_activo
            ).exclude(estado='Cancelada')

            if es_investigacion:
                # Investigación: si CUALQUIER grupo (o estudiante individual) reservó
                # el bloque, ya no está disponible para otro grupo
                if asesorias_en_bloque.exists():
                    # Verificar si el propio grupo ya reservó este bloque
                    if grupo_del_estudiante:
                        ya_reservado_por_mi_grupo = asesorias_en_bloque.filter(
                            grupo_investigacion=grupo_del_estudiante
                        ).exists()
                        if ya_reservado_por_mi_grupo:
                            return  # El propio grupo ya tiene este bloque
                    return  # Otro grupo/estudiante lo tiene → no disponible

                # Bloque libre para investigación
                bloques_data.append({
                    'id':                  bloque.id,
                    'fecha':               bloque_fecha.strftime('%Y-%m-%d'),
                    'dia_semana':          dia,
                    'hora_inicio':         bloque_hora_inicio.strftime('%H:%M'),
                    'hora_fin':            bloque_hora_fin.strftime('%H:%M'),
                    'lugar':               bloque.lugar,
                    'asignatura_asignada': None,
                    'mismo_semestre':      False,
                    'disponible':          True,
                    'tipo_horario':        tipo_horario,
                    'periodo_id':          periodo_activo.id,
                    'es_investigacion':    True,
                    'grupo_id':            grupo_del_estudiante.id if grupo_del_estudiante else None,
                })

            else:
                # Lógica individual original
                tiene_asesoria = asesorias_en_bloque.filter(
                    estudiante=request.user
                ).exists()

                if asesorias_en_bloque.exists() and not tiene_asesoria:
                    asesoria_existente       = asesorias_en_bloque.first()
                    asignatura_existente_id  = asesoria_existente.asignatura.id

                    # Obtener semestre del participante para comparación
                    if asesoria_existente.estudiante:
                        semestre_existente = asesoria_existente.estudiante.semestre
                    elif asesoria_existente.grupo_investigacion:
                        primer_est = asesoria_existente.grupo_investigacion.estudiantes.first()
                        semestre_existente = primer_est.semestre if primer_est else None
                    else:
                        semestre_existente = None

                    mostrar = (
                        (asignatura_id and int(asignatura_id) == asignatura_existente_id)
                        or (not asignatura_id and semestre_estudiante == semestre_existente)
                    )
                    if mostrar:
                        bloques_data.append({
                            'id':                  bloque.id,
                            'fecha':               bloque_fecha.strftime('%Y-%m-%d'),
                            'dia_semana':          dia,
                            'hora_inicio':         bloque_hora_inicio.strftime('%H:%M'),
                            'hora_fin':            bloque_hora_fin.strftime('%H:%M'),
                            'lugar':               bloque.lugar,
                            'asignatura_asignada': asignatura_existente_id,
                            'mismo_semestre':      True,
                            'disponible':          True,
                            'tipo_horario':        tipo_horario,
                            'periodo_id':          periodo_activo.id,
                            'es_investigacion':    False,
                        })

                elif not tiene_asesoria:
                    bloques_data.append({
                        'id':                  bloque.id,
                        'fecha':               bloque_fecha.strftime('%Y-%m-%d'),
                        'dia_semana':          dia,
                        'hora_inicio':         bloque_hora_inicio.strftime('%H:%M'),
                        'hora_fin':            bloque_hora_fin.strftime('%H:%M'),
                        'lugar':               bloque.lugar,
                        'asignatura_asignada': None,
                        'mismo_semestre':      False,
                        'disponible':          True,
                        'tipo_horario':        tipo_horario,
                        'periodo_id':          periodo_activo.id,
                        'es_investigacion':    False,
                    })

        # ── Adicionales (prioridad) ──────────────────────────────────────────
        for bloque in bloques_adicionales:
            clave = (bloque.fecha, bloque.hora_inicio, bloque.hora_fin)
            conflictos_horarios[clave] = 'adicional'
            _procesar_bloque(bloque, 'adicional')

        # ── Regulares ────────────────────────────────────────────────────────
        for bloque in bloques_regulares:
            clave = (bloque.fecha, bloque.hora_inicio, bloque.hora_fin)
            if clave in conflictos_horarios:
                continue
            _procesar_bloque(bloque, 'regular')

        bloques_data.sort(key=lambda x: (x['fecha'], x['hora_inicio']))
        return JsonResponse({'bloques_horario': bloques_data})

    except ObjectDoesNotExist:
        return JsonResponse({'error': 'Docente no encontrado'}, status=404)

@csrf_exempt
def solicitar_asesoria(request):
    """
    Crea una solicitud de asesoría.
    - Asignatura normal  → asesoría individual (lógica existente).
    - Asignatura de investigación → asesoría grupal ligada al GrupoInvestigacion
      activo del estudiante para esa asignatura y periodo.
    """
    if request.method != 'POST':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    try:
        data = json.loads(request.body)

        asignatura_id      = data.get('asignatura_id')
        docente_id         = data.get('docente_id')
        bloques_horario_ids = data.get('bloques_horario_ids', [])
        motivo             = data.get('motivo', '')

        if 'bloque_horario_id' in data and not bloques_horario_ids:
            bloques_horario_ids = [data.get('bloque_horario_id')]

        if not all([asignatura_id, docente_id]) or not bloques_horario_ids:
            return JsonResponse({'error': 'Faltan datos obligatorios'}, status=400)

        periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()
        if not periodo_activo:
            return JsonResponse({'error': 'No hay un periodo activo disponible'}, status=400)

        # ── Validar bloques ──────────────────────────────────────────────────
        bloques_horario = []
        fecha_referencia = None
        for bloque_id in bloques_horario_ids:
            try:
                bloque = BloqueHorario.objects.get(id=bloque_id)
                bloques_horario.append(bloque)
                if fecha_referencia is None:
                    fecha_referencia = bloque.fecha
                elif fecha_referencia != bloque.fecha:
                    return JsonResponse(
                        {'error': 'Todos los bloques deben ser del mismo día'},
                        status=400,
                    )
            except ObjectDoesNotExist:
                return JsonResponse(
                    {'error': f'Bloque {bloque_id} no encontrado'}, status=404
                )

        bloque_principal = bloques_horario[0]

        # ── Obtener asignatura y docente ─────────────────────────────────────
        try:
            asignatura = Asignatura.objects.get(id=asignatura_id, periodo=periodo_activo)
            docente    = Usuario.objects.get(id=docente_id, rol='Docente')
        except ObjectDoesNotExist as e:
            return JsonResponse({'error': str(e)}, status=404)

        # ── Validar que los bloques pertenecen al docente y periodo ──────────
        for bloque in bloques_horario:
            if bloque.horario:
                bloque_docente  = bloque.horario.docente
                bloque_periodo  = bloque.horario.periodo
            elif bloque.horario_adicional:
                bloque_docente  = bloque.horario_adicional.docente
                bloque_periodo  = bloque.horario_adicional.periodo
            else:
                return JsonResponse(
                    {'error': f'Bloque {bloque.id} sin horario válido'}, status=400
                )
            if bloque_docente.id != docente.id:
                return JsonResponse(
                    {'error': f'Bloque {bloque.id} no pertenece al docente'}, status=400
                )
            if bloque_periodo.id != periodo_activo.id:
                return JsonResponse(
                    {'error': f'Bloque {bloque.id} no es del periodo activo'}, status=400
                )

        # ── Determinar si es investigación ───────────────────────────────────
        es_investigacion = _es_asignatura_investigacion(asignatura)

        grupo = None
        estudiante_campo = None

        if es_investigacion:
            # Buscar grupo activo del estudiante para esa asignatura y periodo
            grupo = _get_grupo_investigacion(request.user, asignatura, periodo_activo)
            if not grupo:
                return JsonResponse(
                    {
                        'error': (
                            'No puedes solicitar una asesoría de investigación sin '
                            'pertenecer a un grupo de investigación activo para esta '
                            'asignatura y periodo. Contacta al Director para que te '
                            'asigne a un grupo.'
                        )
                    },
                    status=400,
                )
            # Verificar que el docente esté en el grupo
            if grupo.docente_id != docente.id:
                return JsonResponse(
                    {
                        'error': (
                            f"El docente seleccionado no es el asesor de tu grupo "
                            f"'{grupo.nombre_proyecto or grupo.id}'. "
                            f"Selecciona a '{grupo.docente.nombre_usuario}'."
                        )
                    },
                    status=400,
                )
        else:
            estudiante_campo = request.user

        # ── Verificar disponibilidad de bloques ──────────────────────────────
        for bloque in bloques_horario:
            asesorias_existentes = Asesoria.objects.filter(
                bloques_horario=bloque, periodo=periodo_activo
            ).exclude(estado='Cancelada')

            if es_investigacion:
                # Para investigación: si CUALQUIER asesoría (individual o grupal)
                # ocupa el bloque, no está disponible
                if asesorias_existentes.exists():
                    # A menos que sea la propia asesoría del grupo (no debería pasar
                    # al crear, pero como salvaguarda)
                    conflicto = asesorias_existentes.exclude(
                        grupo_investigacion=grupo
                    ).first()
                    if conflicto:
                        return JsonResponse(
                            {'error': f'El bloque {bloque.id} ya está reservado.'},
                            status=400,
                        )
            else:
                # Lógica individual: verificar conflicto de asignatura y duplicado
                if asesorias_existentes.exists():
                    asignaturas_en_bloque = set(
                        a.asignatura.id for a in asesorias_existentes
                    )
                    if asignaturas_en_bloque and int(asignatura_id) not in asignaturas_en_bloque:
                        return JsonResponse(
                            {
                                'error': f'El bloque {bloque.id} está asignado a otra asignatura.',
                                'asignatura_actual': list(asignaturas_en_bloque)[0],
                            },
                            status=400,
                        )
                    if asesorias_existentes.filter(estudiante=request.user).exists():
                        return JsonResponse(
                            {'error': f'Ya tienes una asesoría en el bloque {bloque.id}'},
                            status=400,
                        )

        # ── Validar cruce de horario del estudiante ──────────────────────────
        # Un estudiante no puede tener dos asesorías que se solapen en tiempo,
        # aunque sean con docentes distintos.
        asesorias_del_estudiante = Asesoria.objects.filter(
            Q(estudiante=request.user) | Q(grupo_investigacion__estudiantes=request.user),
            periodo=periodo_activo,
        ).exclude(estado='Cancelada').distinct()

        for bloque_nuevo in bloques_horario:
            # Solapamiento: inicio_nuevo < fin_existente AND fin_nuevo > inicio_existente
            conflicto = asesorias_del_estudiante.filter(
                bloque_horario__fecha=bloque_nuevo.fecha,
                bloque_horario__hora_inicio__lt=bloque_nuevo.hora_fin,
                bloque_horario__hora_fin__gt=bloque_nuevo.hora_inicio,
            ).first()

            if not conflicto:
                conflicto = asesorias_del_estudiante.filter(
                    bloques_horario__fecha=bloque_nuevo.fecha,
                    bloques_horario__hora_inicio__lt=bloque_nuevo.hora_fin,
                    bloques_horario__hora_fin__gt=bloque_nuevo.hora_inicio,
                ).first()

            if conflicto:
                hi = bloque_nuevo.hora_inicio.strftime('%I:%M %p')
                hf = bloque_nuevo.hora_fin.strftime('%I:%M %p')
                return JsonResponse(
                    {
                        'error': (
                            f'Ya tienes una asesoría programada que se cruza con el '
                            f'horario seleccionado ({bloque_nuevo.fecha} de {hi} a {hf}). '
                            f'No puedes tener dos asesorías al mismo tiempo.'
                        )
                    },
                    status=400,
                )

        # ── Crear la asesoría ────────────────────────────────────────────────
        with transaction.atomic():
            asesoria = Asesoria.objects.create(
                estudiante=estudiante_campo,           # None si es grupal
                grupo_investigacion=grupo,             # None si es individual
                docente=docente,
                asignatura=asignatura,
                bloque_horario=bloque_principal,
                motivo=motivo,
                estado='Aprobada',
                periodo=periodo_activo,
            )

            for bloque in bloques_horario:
                if bloque != bloque_principal:
                    AsesoriaBloque.objects.create(
                        asesoria=asesoria, bloque_horario=bloque
                    )

        # ── Correo al docente ────────────────────────────────────────────────
        try:
            participantes_str = ', '.join(
                e['nombre_usuario'] for e in _serializar_participantes_asesoria(asesoria)
            )
            context = {
                'nombre_docente':    docente.nombre_usuario,
                'nombre_estudiante': participantes_str,
                'correo_estudiante': (
                    request.user.correo
                    if not es_investigacion
                    else ', '.join(
                        e['correo'] for e in _serializar_participantes_asesoria(asesoria)
                    )
                ),
                'asignatura':  asignatura.nombre,
                'periodo':     periodo_activo.codigo,
                'motivo':      motivo,
                'es_grupal':   es_investigacion,
                'nombre_grupo': grupo.nombre_proyecto if grupo else None,
                'bloques': [
                    {
                        'fecha':       _formatear_fecha_es(b.fecha),
                        'hora_inicio': _formatear_hora_12h(b.hora_inicio),
                        'hora_fin':    _formatear_hora_12h(b.hora_fin),
                        'lugar':       b.lugar,
                    }
                    for b in bloques_horario
                ],
            }
            html_content = render_to_string('emails/solicitar_asesoria.html', context)
            msg = EmailMultiAlternatives(
                subject='Nueva asesoría programada — Academic Advising',
                body="",
                from_email="academicadvisingcesmag@gmail.com",
                to=[docente.correo],
            )
            msg.attach_alternative(html_content, "text/html")
            logo_paths = {
                'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
            }
            for cid, path in logo_paths.items():
                with open(path, 'rb') as f:
                    img = MIMEImage(f.read())
                    img.add_header('Content-ID', f'<{cid}>')
                    img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                    msg.attach(img)
            msg.send(fail_silently=True)
        except Exception as e:
            print(f"Error al enviar correo: {e}")

        return JsonResponse({
            'success':    True,
            'message':    'Asesoría programada exitosamente',
            'asesoria_id': asesoria.id,
            'periodo':    periodo_activo.codigo,
            'es_grupal':  es_investigacion,
            'grupo_id':   grupo.id if grupo else None,
        })

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)

@csrf_exempt
def cancelar_asesoria(request, asesoria_id):
    """
    Cancela una asesoría (soft-delete). Cualquier miembro del grupo puede cancelar la asesoría grupal.
    Requiere motivo de cancelación; si es 'Otro', también descripcion_cancelacion.
    """
    if request.method != 'POST':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, Exception):
        data = {}

    motivo_select = data.get('motivo', '').strip()
    motivo_texto  = data.get('motivo_texto', '').strip()

    MOTIVOS_VALIDOS = [
        'Problemas personales',
        'Cruce de horario',
        'Ya no necesita la asesoría',
        'Otro',
    ]
    if motivo_select not in MOTIVOS_VALIDOS:
        return JsonResponse({'error': 'Debes seleccionar un motivo de cancelación válido.'}, status=400)

    if motivo_select == 'Otro' and not motivo_texto:
        return JsonResponse({'error': 'Debes describir el motivo cuando seleccionas "Otro".'}, status=400)

    try:
        # Permitir que cualquier miembro del grupo pueda cancelar
        try:
            asesoria = Asesoria.objects.get(id=asesoria_id, estudiante=request.user)
        except Asesoria.DoesNotExist:
            # Intentar como miembro de grupo
            asesoria = Asesoria.objects.filter(
                id=asesoria_id,
                grupo_investigacion__estudiantes=request.user
            ).first()
            if not asesoria:
                return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)

        if asesoria.estado not in ['Solicitada', 'Aprobada']:
            return JsonResponse(
                {'error': 'No se puede cancelar una asesoría en estado ' + asesoria.estado},
                status=400,
            )

        docente_correo = asesoria.docente.correo
        docente_nombre = asesoria.docente.nombre_usuario
        asignatura     = asesoria.asignatura.nombre
        es_grupal      = asesoria.grupo_investigacion is not None

        participantes  = _serializar_participantes_asesoria(asesoria)
        nombre_participantes = ', '.join(p['nombre_usuario'] for p in participantes)

        bloques_info = [
            {
                'fecha':       _formatear_fecha_es(b.fecha),
                'hora_inicio': _formatear_hora_12h(b.hora_inicio),
                'hora_fin':    _formatear_hora_12h(b.hora_fin),
                'lugar':       b.lugar,
            }
            for b in asesoria.bloques_horario.all()
        ]

        # Soft-delete: cambiar estado a Cancelada y registrar motivo
        asesoria.estado = 'Cancelada'
        asesoria.motivo_cancelacion = motivo_select
        asesoria.descripcion_cancelacion = motivo_texto if motivo_select == 'Otro' else None
        asesoria.cancelada_por = 'Estudiante'
        asesoria.fecha_cancelacion = timezone.now()
        asesoria.save(update_fields=[
            'estado', 'motivo_cancelacion', 'descripcion_cancelacion',
            'cancelada_por', 'fecha_cancelacion',
        ])

        motivo_display = motivo_texto if motivo_select == 'Otro' else motivo_select

        try:
            context = {
                'nombre_docente':          docente_nombre,
                'nombre_estudiante':       nombre_participantes,
                'correo_estudiante':       request.user.correo,
                'asignatura':              asignatura,
                'bloques':                 bloques_info,
                'es_grupal':               es_grupal,
                'motivo_cancelacion':      motivo_select,
                'descripcion_cancelacion': motivo_display,
            }
            html_content = render_to_string('emails/cancelar_asesoria.html', context)
            msg = EmailMultiAlternatives(
                subject='Asesoría cancelada — Academic Advising',
                body="",
                from_email="academicadvisingcesmag@gmail.com",
                to=[docente_correo],
            )
            msg.attach_alternative(html_content, "text/html")
            logo_paths = {
                'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
            }
            for cid, path in logo_paths.items():
                with open(path, 'rb') as f:
                    img = MIMEImage(f.read())
                    img.add_header('Content-ID', f'<{cid}>')
                    img.add_header('Content-Disposition', 'inline', filename=os.path.basename(path))
                    msg.attach(img)
            msg.send(fail_silently=True)
        except Exception as e:
            print(f"Error al enviar correo: {e}")

        return JsonResponse({'success': True, 'message': 'Asesoría cancelada exitosamente'})

    except ObjectDoesNotExist:
        return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)


def mis_asesorias(request):
    """
    Devuelve las asesorías del estudiante autenticado.
    Incluye asesorías individuales y asesorías grupales (investigación)
    en las que el estudiante es miembro del grupo.
    """
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    ahora        = timezone.localtime(timezone.now())
    fecha_actual = ahora.date()
    hora_actual  = ahora.time()

    # Actualizar estados de asesorías pasadas
    for qs in [
        Asesoria.objects.filter(
            estudiante=request.user,
            estado__in=['Aprobada', 'En curso'],
            bloques_horario__fecha__lte=fecha_actual,
        ).distinct(),
        Asesoria.objects.filter(
            grupo_investigacion__estudiantes=request.user,
            estado__in=['Aprobada', 'En curso'],
            bloques_horario__fecha__lte=fecha_actual,
        ).distinct(),
    ]:
        for asesoria in qs:
            ultimo_bloque = asesoria.bloques_horario.order_by('-fecha', '-hora_fin').first()
            if ultimo_bloque:
                if (ultimo_bloque.fecha < fecha_actual or
                        (ultimo_bloque.fecha == fecha_actual and
                         ultimo_bloque.hora_fin < hora_actual)):
                    asesoria.estado = 'Finalizada'
                    asesoria.save()
                elif (ultimo_bloque.fecha == fecha_actual and
                      ultimo_bloque.hora_inicio <= hora_actual <= ultimo_bloque.hora_fin):
                    asesoria.estado = 'En curso'
                    asesoria.save()

    # Obtener TODAS las asesorías relevantes para este estudiante (incluidas las canceladas)
    ids_individuales = Asesoria.objects.filter(
        estudiante=request.user
    ).values_list('id', flat=True)

    ids_grupales = Asesoria.objects.filter(
        grupo_investigacion__estudiantes=request.user
    ).values_list('id', flat=True)

    # Asesorías de grupos eliminados donde el estudiante aparece en el histórico
    ids_historicos = Asesoria.objects.filter(
        grupo_investigacion__isnull=True,
        participantes_historicos__contains=[{"id": request.user.id}],
    ).values_list('id', flat=True)

    from django.db.models import Min
    asesorias = Asesoria.objects.filter(
        id__in=list(ids_individuales) + list(ids_grupales) + list(ids_historicos)
    ).distinct().annotate(
        primera_fecha=Min('bloques_horario__fecha'),
        primera_hora=Min('bloques_horario__hora_inicio'),
    ).order_by('primera_fecha', 'primera_hora', 'fecha_solicitud')

    asesorias_data = []
    for asesoria in asesorias:
        bloques = asesoria.bloques_horario.all().order_by('fecha', 'hora_inicio')
        if not bloques.exists():
            continue

        primer_bloque = bloques.first()
        ultimo_bloque = bloques.last() if bloques.count() > 1 else primer_bloque
        fecha_asesoria = primer_bloque.fecha
        hora_inicio    = primer_bloque.hora_inicio
        hora_fin       = ultimo_bloque.hora_fin

        ha_finalizado = (fecha_asesoria < fecha_actual or
                         (fecha_asesoria == fecha_actual and hora_fin < hora_actual))
        en_curso = (fecha_asesoria == fecha_actual and
                    hora_inicio <= hora_actual <= hora_fin)

        if asesoria.estado != 'Cancelada':
            if en_curso and asesoria.estado != "En curso":
                asesoria.estado = "En curso"; asesoria.save()
            elif ha_finalizado and asesoria.estado != "Finalizada":
                asesoria.estado = "Finalizada"; asesoria.save()
            elif not ha_finalizado and not en_curso and asesoria.estado not in ["Aprobada", "Solicitada"]:
                asesoria.estado = "Aprobada"; asesoria.save()

        estado_mostrar = asesoria.estado if asesoria.estado == 'Cancelada' else (
            "En curso" if en_curso else asesoria.estado
        )

        # ── Bloques con asistencia ───────────────────────────────────────────
        bloques_data = []
        for bloque in bloques:
            ab = AsesoriaBloque.objects.filter(
                asesoria=asesoria, bloque_horario=bloque
            ).first()
            if ab:
                asistencia_docente_final  = ab.get_estado_asistencia_docente_final()
                asistencia_estudiante     = ab.asistencia_estudiante_por_docente
                estudiante_ya_registro    = ab.asistencia_docente_por_estudiante != 'Pendiente'
                hay_conflicto             = ab.hay_conflicto_asistencia_docente()
            else:
                asistencia_docente_final  = 'Pendiente'
                asistencia_estudiante     = 'Pendiente'
                estudiante_ya_registro    = False
                hay_conflicto             = False

            bloques_data.append({
                'id':           bloque.id,
                'fecha':        bloque.fecha.strftime('%Y-%m-%d'),
                'hora_inicio':  bloque.hora_inicio.strftime('%H:%M'),
                'hora_fin':     bloque.hora_fin.strftime('%H:%M'),
                'lugar':        bloque.lugar,
                'asistencia_docente':                     asistencia_docente_final,
                'asistencia_estudiante':                  asistencia_estudiante,
                'asistencia_registrada_por_estudiante':   estudiante_ya_registro,
                'hay_conflicto_asistencia':               hay_conflicto,
                'asistencia_docente_por_docente':    ab.asistencia_docente_por_docente if ab else 'Pendiente',
                'asistencia_docente_por_estudiante': ab.asistencia_docente_por_estudiante if ab else 'Pendiente',
            })

        estudiante_ya_registro_todos = all(
            b.get('asistencia_registrada_por_estudiante', False) for b in bloques_data
        )
        docente_asistio_algun_bloque = any(
            b.get('asistencia_docente') == 'Si asistió' for b in bloques_data
        )

        # ── Datos del grupo si es grupal ─────────────────────────────────────
        es_grupal    = asesoria.grupo_investigacion is not None or bool(asesoria.nombre_grupo_historico)
        grupo_info   = None
        if asesoria.grupo_investigacion:
            g = asesoria.grupo_investigacion
            grupo_info = {
                'id':              g.id,
                'nombre_proyecto': g.nombre_proyecto or '',
                'estudiantes':     _serializar_participantes_asesoria(asesoria),
            }
        elif asesoria.nombre_grupo_historico:
            grupo_info = {
                'id':              None,
                'nombre_proyecto': asesoria.nombre_grupo_historico + ' (grupo eliminado)',
                'estudiantes':     _serializar_participantes_asesoria(asesoria),
            }

        asesorias_data.append({
            'id':            asesoria.id,
            'asignatura':    asesoria.asignatura.nombre,
            'docente':       asesoria.docente.correo,
            'nombre_docente': asesoria.docente.nombre_usuario,
            'fecha':         fecha_asesoria.strftime('%Y-%m-%d'),
            'hora_inicio':   hora_inicio.strftime('%H:%M'),
            'hora_fin':      hora_fin.strftime('%H:%M'),
            'lugar':         primer_bloque.lugar if primer_bloque else 'No especificado',
            'bloques':       bloques_data,
            'estado':        estado_mostrar,
            'estado_original': asesoria.estado,
            'fecha_solicitud': timezone.localtime(asesoria.fecha_solicitud).strftime('%Y-%m-%d %H:%M'),
            'motivo':        asesoria.motivo,
            'compromisos':   asesoria.compromisos,
            'puede_registrar_asistencia': (
                estado_mostrar == 'Finalizada' and not estudiante_ya_registro_todos
            ),
            'docente_asistio': docente_asistio_algun_bloque,
            'puede_comentar':  (
                estado_mostrar == 'Finalizada'
                and asesoria.comentario_calificacion is None
            ),
            'tiene_comentario_pendiente': (
                asesoria.estado == 'Finalizada'
                and asesoria.comentario_calificacion is None
            ),
            'comentario':     asesoria.comentario_calificacion,
            'fecha_comentario': (
                asesoria.fecha_calificacion.strftime('%Y-%m-%d %H:%M')
                if asesoria.fecha_calificacion else None
            ),
            'ha_finalizado':  ha_finalizado,
            'en_curso':       en_curso,
            'asistencia_estudiante': asesoria.asistencia_estudiante,
            'asistencia_docente':    asesoria.asistencia_docente,
            # ── Campos cancelación ───────────────────────────────────────────
            'motivo_cancelacion':      asesoria.motivo_cancelacion,
            'descripcion_cancelacion': asesoria.descripcion_cancelacion,
            'cancelada_por':           asesoria.cancelada_por,
            'fecha_cancelacion': (
                timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M')
                if asesoria.fecha_cancelacion else None
            ),
            # ── Campos grupales ──────────────────────────────────────────────
            'es_grupal':     es_grupal,
            'grupo':         grupo_info,
            'participantes': _serializar_participantes_asesoria(asesoria),
        })

    return JsonResponse({'asesorias': asesorias_data})


@csrf_exempt
def comentar_asesoria(request, asesoria_id):
    """Permite al estudiante (o cualquier miembro del grupo) comentar una asesoría finalizada."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    try:
        # Individual o grupal (incluyendo grupos eliminados)
        try:
            asesoria = Asesoria.objects.get(id=asesoria_id, estudiante=request.user)
        except Asesoria.DoesNotExist:
            asesoria = Asesoria.objects.filter(
                id=asesoria_id,
                grupo_investigacion__estudiantes=request.user,
            ).first() or Asesoria.objects.filter(
                id=asesoria_id,
                grupo_investigacion__isnull=True,
                participantes_historicos__contains=[{"id": request.user.id}],
            ).first()
            if not asesoria:
                return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)

        if asesoria.estado != 'Finalizada':
            return JsonResponse(
                {'error': 'Solo se pueden comentar asesorías finalizadas'}, status=400
            )

        data      = json.loads(request.body)
        comentario = data.get('comentario', '')

        asesoria.comentario_calificacion = comentario if comentario else None
        asesoria.fecha_calificacion      = timezone.now()
        asesoria.save()

        return JsonResponse({'success': True, 'message': 'Comentario registrado exitosamente'})

    except ObjectDoesNotExist:
        return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)


@csrf_exempt
def registrar_asistencia_docente(request, asesoria_id):
    """
    Permite al estudiante (o cualquier miembro del grupo) registrar
    la asistencia del docente en asesorías finalizadas.
    """
    if request.method != 'POST':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    try:
        # Buscar la asesoría: individual, grupal o grupo eliminado
        try:
            asesoria = Asesoria.objects.get(id=asesoria_id, estudiante=request.user)
        except Asesoria.DoesNotExist:
            asesoria = Asesoria.objects.filter(
                id=asesoria_id,
                grupo_investigacion__estudiantes=request.user,
            ).first() or Asesoria.objects.filter(
                id=asesoria_id,
                grupo_investigacion__isnull=True,
                participantes_historicos__contains=[{"id": request.user.id}],
            ).first()
            if not asesoria:
                return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)

        if asesoria.estado != 'Finalizada':
            return JsonResponse(
                {'error': 'Solo se puede registrar asistencia en asesorías finalizadas'},
                status=400,
            )

        data               = json.loads(request.body)
        bloques_asistencia = data.get('bloques_asistencia', [])

        if not bloques_asistencia:
            return JsonResponse({'error': 'No se proporcionó información de asistencia'}, status=400)

        for bloque_data in bloques_asistencia:
            bloque_id                     = bloque_data.get('bloque_id')
            asistencia_docente_estudiante = bloque_data.get('asistencia_docente', 'Pendiente')

            if asistencia_docente_estudiante not in ['Pendiente', 'No asistió', 'Si asistió']:
                return JsonResponse(
                    {'error': f'Estado inválido: {asistencia_docente_estudiante}'}, status=400
                )

            try:
                ab = AsesoriaBloque.objects.get(
                    asesoria=asesoria, bloque_horario_id=bloque_id
                )
                ab.asistencia_docente_por_estudiante = asistencia_docente_estudiante
                ab.fecha_registro_estudiante         = timezone.now()
                ab.save()
            except AsesoriaBloque.DoesNotExist:
                return JsonResponse(
                    {'error': f'Bloque {bloque_id} no asociado a esta asesoría'}, status=400
                )

        asesoria.actualizar_asistencia_general()

        bloques         = asesoria.bloques_asesoria.all()
        docente_asistio = any(
            b.get_estado_asistencia_docente_final() == 'Si asistió' for b in bloques
        )

        return JsonResponse({
            'success':                    True,
            'message':                    'Asistencia registrada correctamente.',
            'docente_asistio_algun_bloque': docente_asistio,
            'asistencia_general_docente': asesoria.asistencia_docente,
            'asistencia_general_estudiante': asesoria.asistencia_estudiante,
        })

    except ObjectDoesNotExist:
        return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)

@csrf_exempt
def asesorias_programadas_docente(request):
    """Asesorías pendientes del docente. Incluye info grupal cuando aplica."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Docente':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    finalizar_asesorias_pasadas()

    try:
        Periodo.objects.get(activo=True)
    except ObjectDoesNotExist:
        return JsonResponse({'error': 'No hay periodo académico activo'}, status=400)

    ahora_utc  = timezone.now()
    ahora_local = ahora_utc - timedelta(hours=5)
    fecha_actual = ahora_local.date()
    hora_actual  = ahora_local.time()

    fecha = request.GET.get('fecha')

    if fecha:
        try:
            fecha_obj = datetime.strptime(fecha, '%Y-%m-%d').date()
            ids = Asesoria.objects.filter(
                docente=request.user,
                estado='Aprobada',
                bloques_asesoria__bloque_horario__fecha=fecha_obj,
            ).values_list('id', flat=True).distinct()
        except ValueError:
            return JsonResponse({'error': 'Formato de fecha inválido. Use YYYY-MM-DD'}, status=400)
    else:
        ids = Asesoria.objects.filter(
            docente=request.user, estado='Aprobada'
        ).filter(
            Q(bloques_asesoria__bloque_horario__fecha__gt=fecha_actual) |
            Q(
                bloques_asesoria__bloque_horario__fecha=fecha_actual,
                bloques_asesoria__bloque_horario__hora_fin__gt=hora_actual,
            )
        ).values_list('id', flat=True).distinct()

    from django.db.models import Min
    asesorias = Asesoria.objects.filter(id__in=ids).annotate(
        primer_fecha=Min('bloques_asesoria__bloque_horario__fecha'),
        primer_hora=Min('bloques_asesoria__bloque_horario__hora_inicio'),
    ).order_by('primer_fecha', 'primer_hora')

    asesorias_data = []
    for asesoria in asesorias:
        bloques_asesoria = asesoria.bloques_asesoria.all().order_by(
            'bloque_horario__fecha', 'bloque_horario__hora_inicio'
        )
        if not bloques_asesoria.exists():
            continue

        primer_bloque = bloques_asesoria.first().bloque_horario
        es_grupal     = asesoria.grupo_investigacion is not None or bool(asesoria.nombre_grupo_historico)

        # Participantes
        participantes = _serializar_participantes_asesoria(asesoria)

        asesoria_data = {
            'id':          asesoria.id,
            'asignatura':  asesoria.asignatura.nombre,
            'fecha':       primer_bloque.fecha.strftime('%Y-%m-%d'),
            'fecha_inicio': primer_bloque.fecha.strftime('%Y-%m-%d'),
            'hora_inicio': primer_bloque.hora_inicio.strftime('%H:%M'),
            'hora_fin':    primer_bloque.hora_fin.strftime('%H:%M'),
            'estado':      asesoria.estado,
            'motivo':      asesoria.motivo,
            'es_grupal':   es_grupal,
            'participantes': participantes,
        }

        # Compatibilidad: campo 'estudiante' con el primer participante
        if participantes:
            asesoria_data['estudiante'] = participantes[0]
            if asesoria.grupo_investigacion:
                g = asesoria.grupo_investigacion
                asesoria_data['grupo'] = {
                    'id':              g.id,
                    'nombre_proyecto': g.nombre_proyecto or '',
                    'estudiantes':     participantes,
                }
            elif asesoria.nombre_grupo_historico:
                asesoria_data['grupo'] = {
                    'id':              None,
                    'nombre_proyecto': asesoria.nombre_grupo_historico + ' (grupo eliminado)',
                    'estudiantes':     participantes,
                }
        elif asesoria.estudiante:
            est = asesoria.estudiante
            asesoria_data['estudiante'] = {
                'id':             est.id,
                'correo':         est.correo,
                'nombre_usuario': est.nombre_usuario,
                'semestre':       getattr(est, 'semestre', None),
                'grupo':          getattr(est, 'grupo', None),
            }

        bloques_data = []
        for ba in bloques_asesoria:
            b = ba.bloque_horario
            bloques_data.append({
                'id':          b.id,
                'fecha':       b.fecha.strftime('%Y-%m-%d'),
                'dia_semana':  getattr(b, 'dia_semana', ''),
                'hora_inicio': b.hora_inicio.strftime('%H:%M'),
                'hora_fin':    b.hora_fin.strftime('%H:%M'),
                'lugar':       b.lugar,
            })

        asesoria_data['bloques'] = bloques_data
        asesorias_data.append(asesoria_data)

    return JsonResponse({'asesorias': asesorias_data})


@csrf_exempt
def asesorias_finalizadas_docente(request):
    """Obtiene las asesorías finalizadas para el docente actual con asistencia por bloque.
    Incluye info grupal cuando la asesoría pertenece a un grupo de investigación."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Docente':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    finalizar_asesorias_pasadas()

    ahora_utc   = timezone.now()
    ahora_local = ahora_utc - timedelta(hours=5)
    fecha_actual = ahora_local.date()

    ids_base = Asesoria.objects.filter(
        docente=request.user,
        estado='Finalizada'
    ).values_list('id', flat=True).distinct()

    # ── Filtros opcionales ───────────────────────────────────────────────────
    filtro_temporal = request.GET.get('filtro_temporal')
    if filtro_temporal:
        if filtro_temporal == 'hoy':
            ids_base = Asesoria.objects.filter(
                id__in=ids_base,
                bloques_asesoria__bloque_horario__fecha=fecha_actual
            ).values_list('id', flat=True).distinct()
        elif filtro_temporal == 'semana':
            inicio_semana = fecha_actual - timedelta(days=fecha_actual.weekday())
            fin_semana    = inicio_semana + timedelta(days=6)
            ids_base = Asesoria.objects.filter(
                id__in=ids_base,
                bloques_asesoria__bloque_horario__fecha__range=[inicio_semana, fin_semana]
            ).values_list('id', flat=True).distinct()
        elif filtro_temporal == 'mes':
            ids_base = Asesoria.objects.filter(
                id__in=ids_base,
                bloques_asesoria__bloque_horario__fecha__month=fecha_actual.month,
                bloques_asesoria__bloque_horario__fecha__year=fecha_actual.year
            ).values_list('id', flat=True).distinct()
        elif filtro_temporal == 'pasadas':
            ids_base = Asesoria.objects.filter(
                id__in=ids_base,
                bloques_asesoria__bloque_horario__fecha__lt=fecha_actual
            ).values_list('id', flat=True).distinct()

    fecha_especifica = request.GET.get('fecha_especifica')
    if fecha_especifica:
        try:
            fecha_obj = datetime.strptime(fecha_especifica, '%Y-%m-%d').date()
            ids_base = Asesoria.objects.filter(
                id__in=ids_base,
                bloques_asesoria__bloque_horario__fecha=fecha_obj
            ).values_list('id', flat=True).distinct()
        except ValueError:
            return JsonResponse({'error': 'Formato de fecha inválido. Use YYYY-MM-DD'}, status=400)

    # Filtro por correo o nombre de estudiante (aplica solo a asesorías individuales)
    correo_estudiante = request.GET.get('correo_estudiante')
    if correo_estudiante:
        ids_base = Asesoria.objects.filter(
            id__in=ids_base,
            estudiante__correo__icontains=correo_estudiante
        ).values_list('id', flat=True).distinct()

    nombre_estudiante = request.GET.get('nombre_estudiante')
    if nombre_estudiante:
        # Buscar en asesorías individuales y en miembros de grupos
        ids_individual = Asesoria.objects.filter(
            id__in=ids_base,
            estudiante__nombre_usuario__icontains=nombre_estudiante
        ).values_list('id', flat=True)
        ids_grupal = Asesoria.objects.filter(
            id__in=ids_base,
            grupo_investigacion__estudiantes__nombre_usuario__icontains=nombre_estudiante
        ).values_list('id', flat=True)
        ids_base = list(set(list(ids_individual) + list(ids_grupal)))

    asignatura_id = request.GET.get('asignatura_id')
    if asignatura_id:
        ids_base = Asesoria.objects.filter(
            id__in=ids_base,
            asignatura_id=asignatura_id
        ).values_list('id', flat=True).distinct()

    asistencia_estudiante_pendiente = request.GET.get('asistencia_estudiante_pendiente')
    if asistencia_estudiante_pendiente == 'true':
        ids_base = Asesoria.objects.filter(
            id__in=ids_base,
            bloques_asesoria__asistencia_estudiante_por_docente='Pendiente'
        ).values_list('id', flat=True).distinct()

    asistencia_docente_pendiente = request.GET.get('asistencia_docente_pendiente')
    if asistencia_docente_pendiente == 'true':
        ids_base = Asesoria.objects.filter(
            id__in=ids_base,
            bloques_asesoria__asistencia_docente_por_docente='Pendiente'
        ).values_list('id', flat=True).distinct()

    # ── Ordenar y obtener asesorías ──────────────────────────────────────────
    asesorias = Asesoria.objects.filter(id__in=ids_base).annotate(
        primer_fecha=Min('bloques_asesoria__bloque_horario__fecha'),
        primer_hora=Min('bloques_asesoria__bloque_horario__hora_inicio')
    ).order_by('-primer_fecha', '-primer_hora')

    asesorias_data = []

    for asesoria in asesorias:
        asesorias_bloques = AsesoriaBloque.objects.filter(
            asesoria=asesoria
        ).select_related('bloque_horario').order_by(
            'bloque_horario__fecha', 'bloque_horario__hora_inicio'
        )

        if not asesorias_bloques.exists():
            continue

        primer_bloque = asesorias_bloques.first().bloque_horario

        # ── Bloques con datos de asistencia ──────────────────────────────────
        bloques_data = []
        for asesoria_bloque in asesorias_bloques:
            bloque = asesoria_bloque.bloque_horario
            bloques_data.append({
                'id':           bloque.id,
                'fecha':        bloque.fecha.strftime('%Y-%m-%d'),
                'hora_inicio':  bloque.hora_inicio.strftime('%H:%M'),
                'hora_fin':     bloque.hora_fin.strftime('%H:%M'),
                'lugar':        bloque.lugar,
                'asistencia_estudiante_por_docente':  asesoria_bloque.asistencia_estudiante_por_docente,
                'asistencia_docente_por_docente':     asesoria_bloque.asistencia_docente_por_docente,
                'asistencia_docente_por_estudiante':  asesoria_bloque.asistencia_docente_por_estudiante,
                'estado_asistencia_docente_final':    asesoria_bloque.get_estado_asistencia_docente_final(),
                'conflicto_asistencia':               asesoria_bloque.hay_conflicto_asistencia_docente(),
                'fecha_registro_docente': (
                    asesoria_bloque.fecha_registro_docente.strftime('%Y-%m-%d %H:%M')
                    if asesoria_bloque.fecha_registro_docente else None
                ),
                'fecha_registro_estudiante': (
                    asesoria_bloque.fecha_registro_estudiante.strftime('%Y-%m-%d %H:%M')
                    if asesoria_bloque.fecha_registro_estudiante else None
                ),
                'temas_tratados': asesoria_bloque.temas_tratados,
                'observaciones':  asesoria_bloque.observaciones,
            })

        es_bloque_unico = len(bloques_data) == 1

        # ── Datos grupales o individuales ────────────────────────────────────
        es_grupal     = asesoria.grupo_investigacion is not None or bool(asesoria.nombre_grupo_historico)
        participantes = _serializar_participantes_asesoria(asesoria)

        # Campo 'estudiante' para compatibilidad con frontend existente:
        # si es individual usa el campo directo; si es grupal usa el primer miembro
        if asesoria.estudiante:
            estudiante_data = {
                'id':             asesoria.estudiante.id,
                'correo':         asesoria.estudiante.correo,
                'nombre_usuario': asesoria.estudiante.nombre_usuario,
                'semestre':       asesoria.estudiante.semestre,
                'grupo':          asesoria.estudiante.grupo,
            }
        elif participantes:
            estudiante_data = participantes[0]
        else:
            estudiante_data = {}

        grupo_data = None
        if asesoria.grupo_investigacion:
            g = asesoria.grupo_investigacion
            grupo_data = {
                'id':              g.id,
                'nombre_proyecto': g.nombre_proyecto or '',
                'estudiantes':     participantes,
            }
        elif asesoria.nombre_grupo_historico:
            grupo_data = {
                'id':              None,
                'nombre_proyecto': asesoria.nombre_grupo_historico + ' (grupo eliminado)',
                'estudiantes':     participantes,
            }

        asesorias_data.append({
            'id':                    asesoria.id,
            # ── compatibilidad individual ──
            'estudiante':            estudiante_data,
            'asignatura':            asesoria.asignatura.nombre,
            'fecha':                 primer_bloque.fecha.strftime('%Y-%m-%d'),
            'hora_inicio':           primer_bloque.hora_inicio.strftime('%H:%M'),
            'hora_fin':              primer_bloque.hora_fin.strftime('%H:%M'),
            'lugar':                 primer_bloque.lugar,
            'asistencia_estudiante': asesoria.asistencia_estudiante,
            'asistencia_docente':    asesoria.asistencia_docente,
            'temas_tratados':        asesoria.temas_tratados,
            'observaciones':         asesoria.observaciones,
            'compromisos':           asesoria.compromisos,
            'comentario':            asesoria.comentario_calificacion,
            'fecha_comentario': (
                asesoria.fecha_calificacion.strftime('%Y-%m-%d %H:%M')
                if asesoria.fecha_calificacion else None
            ),
            'tiene_comentario':      asesoria.comentario_calificacion is not None,
            'bloques':               bloques_data,
            'es_bloque_unico':       es_bloque_unico,
            # ── grupales ──
            'es_grupal':             es_grupal,
            'participantes':         participantes,
            'grupo':                 grupo_data,
        })

    return JsonResponse({'asesorias': asesorias_data})


@csrf_exempt
def registrar_asistencia_asesoria(request, asesoria_id):
    """Permite al docente registrar la asistencia y detalles de una asesoría finalizada, por cada bloque"""
    if request.method == 'POST':
        # Verificar que el usuario sea un docente
        if not request.user.is_authenticated or request.user.rol != 'Docente':
            return JsonResponse({'error': 'No autorizado'}, status=403)

        try:
            # Obtener la asesoría con todos sus bloques relacionados
            asesoria = Asesoria.objects.get(id=asesoria_id, docente=request.user)
            
            # Verificar que la asesoría esté finalizada
            if asesoria.estado != 'Finalizada':
                return JsonResponse({'error': 'Solo se puede registrar información en asesorías finalizadas'}, status=400)

            # Obtener datos del request
            data = json.loads(request.body)
            
            # Obtener todos los bloques de esta asesoría
            asesorias_bloques = AsesoriaBloque.objects.filter(asesoria=asesoria).select_related('bloque_horario')
            es_bloque_unico = asesorias_bloques.count() == 1
            
            # SIEMPRE procesar los bloques individuales PRIMERO
            bloques_data = data.get('bloques', [])
            
            if not bloques_data:
                # Si no se envían datos de bloques, pero es un solo bloque,
                # creamos los datos preservando los valores actuales en BD.
                # Así al guardar solo compromisos no se pisan las asistencias ya registradas.
                if es_bloque_unico and asesorias_bloques.exists():
                    ab_unico = asesorias_bloques.first()
                    bloque_unico = ab_unico.bloque_horario
                    bloques_data = [{
                        'id': bloque_unico.id,
                        'asistencia_estudiante': data.get('asistencia_estudiante', ab_unico.asistencia_estudiante_por_docente),
                        'asistencia_docente': data.get('asistencia_docente', ab_unico.asistencia_docente_por_docente),
                        'temas_tratados': data.get('temas_tratados', ab_unico.temas_tratados or ''),
                        'observaciones': data.get('observaciones', ab_unico.observaciones or '')
                    }]
            
            # Procesar la asistencia por bloques
            for bloque_data in bloques_data:
                bloque_id = bloque_data.get('id')
                asistencia_estudiante = bloque_data.get('asistencia_estudiante', 'Pendiente')
                asistencia_docente = bloque_data.get('asistencia_docente', 'Pendiente')
                temas_bloque = bloque_data.get('temas_tratados', '')
                observaciones_bloque = bloque_data.get('observaciones', '')
                
                # LÓGICA AUTOMÁTICA: Si el docente no asistió, el estudiante tampoco asistió
                if asistencia_docente == 'No asistió':
                    asistencia_estudiante = 'No asistió'
                    print(f"DEBUG - Docente no asistió al bloque {bloque_id}, estableciendo estudiante como 'No asistió' automáticamente")
                
                # Validar que los estados sean válidos
                estados_validos = ['Pendiente', 'No asistió', 'Si asistió']
                if asistencia_estudiante not in estados_validos:
                    return JsonResponse({
                        'error': f'Estado de asistencia del estudiante inválido: {asistencia_estudiante}'
                    }, status=400)
                if asistencia_docente not in estados_validos:
                    return JsonResponse({
                        'error': f'Estado de asistencia del docente inválido: {asistencia_docente}'
                    }, status=400)
                
                # Validación adicional: Si el docente no asistió, el estudiante tampoco puede haber asistido
                # (Esta validación debería ser redundante ahora, pero la mantenemos por seguridad)
                if asistencia_docente == 'No asistió' and asistencia_estudiante == 'Si asistió':
                    return JsonResponse({
                        'error': 'No se puede registrar asistencia del estudiante si el docente no asistió al bloque'
                    }, status=400)
                
                try:
                    # Buscar si existe el bloque de asesoría
                    asesoria_bloque = AsesoriaBloque.objects.get(
                        asesoria=asesoria,
                        bloque_horario__id=bloque_id
                    )
                    
                    # Usar los nuevos campos para registro del docente
                    asesoria_bloque.asistencia_estudiante_por_docente = asistencia_estudiante
                    asesoria_bloque.asistencia_docente_por_docente = asistencia_docente
                    asesoria_bloque.temas_tratados = temas_bloque
                    asesoria_bloque.observaciones = observaciones_bloque
                    asesoria_bloque.fecha_registro_docente = timezone.now()
                    asesoria_bloque.save()
                    
                    print(f"DEBUG - Bloque {bloque_id} actualizado:")
                    print(f"  - asistencia_estudiante_por_docente: {asistencia_estudiante}")
                    print(f"  - asistencia_docente_por_docente: {asistencia_docente}")
                    
                except AsesoriaBloque.DoesNotExist:
                    return JsonResponse({
                        'error': f'El bloque con ID {bloque_id} no está asociado a esta asesoría'
                    }, status=400)
            
            # Actualizar campos generales de la asesoría (solo los que no son de asistencia)
            if 'temas_tratados' in data:
                asesoria.temas_tratados = data.get('temas_tratados', '')
            if 'observaciones' in data:
                asesoria.observaciones = data.get('observaciones', '')
            if 'compromisos' in data:
                asesoria.compromisos = data.get('compromisos', '')
            
            # Guardar cambios básicos de la asesoría
            asesoria.save()
            
            # AHORA calcular la asistencia general basándose en los bloques
            print(f"DEBUG - Llamando a actualizar_asistencia_general()")
            asesoria.actualizar_asistencia_general()
            
            # Refrescar la asesoría desde la base de datos
            asesoria.refresh_from_db()
            
            # Obtener todos los bloques de horario actualizados para la respuesta
            asesorias_bloques = AsesoriaBloque.objects.filter(asesoria=asesoria).select_related('bloque_horario')
            
            # Preparar datos de los bloques para la respuesta
            bloques_data = []
            for asesoria_bloque in asesorias_bloques:
                bloque = asesoria_bloque.bloque_horario
                bloques_data.append({
                    'id': bloque.id,
                    'fecha': bloque.fecha.strftime('%Y-%m-%d'),
                    'hora_inicio': bloque.hora_inicio.strftime('%H:%M'),
                    'hora_fin': bloque.hora_fin.strftime('%H:%M'),
                    'lugar': bloque.lugar,
                    # Nuevos campos de asistencia
                    'asistencia_estudiante_por_docente': asesoria_bloque.asistencia_estudiante_por_docente,
                    'asistencia_docente_por_docente': asesoria_bloque.asistencia_docente_por_docente,
                    'asistencia_docente_por_estudiante': asesoria_bloque.asistencia_docente_por_estudiante,
                    'estado_asistencia_docente_final': asesoria_bloque.get_estado_asistencia_docente_final(),
                    'conflicto_asistencia': asesoria_bloque.hay_conflicto_asistencia_docente(),
                    'fecha_registro_docente': asesoria_bloque.fecha_registro_docente.strftime('%Y-%m-%d %H:%M') if asesoria_bloque.fecha_registro_docente else None,
                    'fecha_registro_estudiante': asesoria_bloque.fecha_registro_estudiante.strftime('%Y-%m-%d %H:%M') if asesoria_bloque.fecha_registro_estudiante else None,
                    'temas_tratados': asesoria_bloque.temas_tratados,
                    'observaciones': asesoria_bloque.observaciones
                })

            return JsonResponse({
                'success': True,
                'message': 'Información de la asesoría actualizada exitosamente',
                'asesoria_id': asesoria.id,
                'asistencia_estudiante': asesoria.asistencia_estudiante,
                'asistencia_docente': asesoria.asistencia_docente,
                'bloques': bloques_data,
                'es_bloque_unico': es_bloque_unico
            })

        except ObjectDoesNotExist:
            return JsonResponse({'error': 'Asesoría no encontrada o no pertenece a este docente'}, status=404)
        except Exception as e:
            import traceback
            traceback.print_exc()
            return JsonResponse({'error': str(e)}, status=500)

    elif request.method == 'GET':
        # Para solicitudes GET, devolver información de la asesoría y sus bloques
        try:
            asesoria = Asesoria.objects.get(id=asesoria_id, docente=request.user)
            
            if asesoria.estado != 'Finalizada':
                return JsonResponse({'error': 'Solo se puede registrar información en asesorías finalizadas'}, status=400)

            # Obtener todos los bloques de horario asociados con su registro de asistencia
            asesorias_bloques = AsesoriaBloque.objects.filter(asesoria=asesoria).select_related('bloque_horario')
            es_bloque_unico = asesorias_bloques.count() == 1
            
            bloques_data = []
            for asesoria_bloque in asesorias_bloques:
                bloque = asesoria_bloque.bloque_horario
                bloques_data.append({
                    'id': bloque.id,
                    'fecha': bloque.fecha.strftime('%Y-%m-%d'),
                    'hora_inicio': bloque.hora_inicio.strftime('%H:%M'),
                    'hora_fin': bloque.hora_fin.strftime('%H:%M'),
                    'lugar': bloque.lugar,
                    # ACTUALIZADO: Nuevos campos de asistencia
                    'asistencia_estudiante_por_docente': asesoria_bloque.asistencia_estudiante_por_docente,
                    'asistencia_docente_por_docente': asesoria_bloque.asistencia_docente_por_docente,
                    'asistencia_docente_por_estudiante': asesoria_bloque.asistencia_docente_por_estudiante,
                    'estado_asistencia_docente_final': asesoria_bloque.get_estado_asistencia_docente_final(),
                    'conflicto_asistencia': asesoria_bloque.hay_conflicto_asistencia_docente(),
                    'fecha_registro_docente': asesoria_bloque.fecha_registro_docente.strftime('%Y-%m-%d %H:%M') if asesoria_bloque.fecha_registro_docente else None,
                    'fecha_registro_estudiante': asesoria_bloque.fecha_registro_estudiante.strftime('%Y-%m-%d %H:%M') if asesoria_bloque.fecha_registro_estudiante else None,
                    'temas_tratados': asesoria_bloque.temas_tratados,
                    'observaciones': asesoria_bloque.observaciones
                })

            return JsonResponse({
                'asesoria_id': asesoria.id,
                'estado': asesoria.estado,
                'asistencia_estudiante': asesoria.asistencia_estudiante,
                'asistencia_docente': asesoria.asistencia_docente,
                'temas_tratados': asesoria.temas_tratados,
                'observaciones': asesoria.observaciones,
                'compromisos': asesoria.compromisos,
                'bloques': bloques_data,
                'es_bloque_unico': es_bloque_unico
            })

        except ObjectDoesNotExist:
            return JsonResponse({'error': 'Asesoría no encontrada o no pertenece a este docente'}, status=404)
        except Exception as e:
            return JsonResponse({'error': str(e)}, status=500)

    return JsonResponse({'error': 'Método no permitido'}, status=405)


def historial_asesorias(request):
    """
    Historial completo de asesorías con filtrado y asistencia por bloque.
    Incluye asesorías individuales y grupales (investigación).
    """
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated:
        return JsonResponse({'error': 'No autorizado'}, status=403)

    # ── Consulta base según rol ──────────────────────────────────────────────
    if request.user.rol == 'Director':
        asesorias = Asesoria.objects.all()
        if request.user.subtipo_director:
            areas      = Area.objects.filter(subtipo_director=request.user.subtipo_director)
            asignaturas = Asignatura.objects.filter(area__in=areas)
            asesorias  = asesorias.filter(asignatura__in=asignaturas)

    elif request.user.rol == 'Docente':
        asesorias = Asesoria.objects.filter(docente=request.user)

    elif request.user.rol == 'Estudiante':
        # Incluir asesorías individuales, grupales y de grupos eliminados (histórico)
        ids_individual = Asesoria.objects.filter(
            estudiante=request.user
        ).values_list('id', flat=True)
        ids_grupal = Asesoria.objects.filter(
            grupo_investigacion__estudiantes=request.user
        ).values_list('id', flat=True)
        ids_historicos = Asesoria.objects.filter(
            grupo_investigacion__isnull=True,
            participantes_historicos__contains=[{"id": request.user.id}],
        ).values_list('id', flat=True)
        asesorias = Asesoria.objects.filter(
            id__in=list(ids_individual) + list(ids_grupal) + list(ids_historicos)
        ).distinct()

    else:
        return JsonResponse({'error': 'Rol de usuario no válido'}, status=403)

    # ── Filtros ──────────────────────────────────────────────────────────────
    fecha_inicio = request.GET.get('fecha_inicio')
    fecha_fin    = request.GET.get('fecha_fin')

    if fecha_inicio:
        try:
            fecha_inicio_obj = datetime.strptime(fecha_inicio, '%Y-%m-%d').date()
            ids_con_fecha = Asesoria.objects.filter(
                bloques_asesoria__bloque_horario__fecha__gte=fecha_inicio_obj
            ).values_list('id', flat=True)
            asesorias = asesorias.filter(id__in=ids_con_fecha)
        except ValueError:
            return JsonResponse({'error': 'Formato de fecha_inicio inválido. Use YYYY-MM-DD'}, status=400)

    if fecha_fin:
        try:
            fecha_fin_obj = datetime.strptime(fecha_fin, '%Y-%m-%d').date()
            ids_con_fecha = Asesoria.objects.filter(
                bloques_asesoria__bloque_horario__fecha__lte=fecha_fin_obj
            ).values_list('id', flat=True)
            asesorias = asesorias.filter(id__in=ids_con_fecha)
        except ValueError:
            return JsonResponse({'error': 'Formato de fecha_fin inválido. Use YYYY-MM-DD'}, status=400)

    asistio_param = request.GET.get('asistio')
    bloque_id_param = request.GET.get('bloque_id')
    if asistio_param is not None:
        try:
            if asistio_param.lower() == 'true':
                estado_asistencia = 'Si asistió'
            elif asistio_param.lower() == 'false':
                estado_asistencia = 'No asistió'
            else:
                estado_asistencia = asistio_param

            if bloque_id_param:
                ids_asist = Asesoria.objects.filter(
                    bloques_asesoria__bloque_horario__id=bloque_id_param,
                    bloques_asesoria__asistencia_estudiante_por_docente=estado_asistencia
                ).values_list('id', flat=True)
                asesorias = asesorias.filter(id__in=ids_asist)
            else:
                ids_asist = Asesoria.objects.filter(
                    bloques_asesoria__asistencia_estudiante_por_docente=estado_asistencia
                ).values_list('id', flat=True)
                asesorias = asesorias.filter(id__in=ids_asist)
        except ValueError:
            return JsonResponse({'error': 'Valor inválido para parámetro asistio'}, status=400)

    asignatura_id = request.GET.get('asignatura_id')
    if asignatura_id:
        try:
            asesorias = asesorias.filter(asignatura_id=int(asignatura_id))
        except ValueError:
            return JsonResponse({'error': 'ID de asignatura inválido'}, status=400)

    estado_filtro = request.GET.get('estado')
    ESTADOS_VALIDOS = ['Aprobada', 'En curso', 'Finalizada', 'Cancelada']
    if estado_filtro and estado_filtro in ESTADOS_VALIDOS:
        asesorias = asesorias.filter(estado=estado_filtro)

    docente_id = request.GET.get('docente_id')
    if docente_id and request.user.rol == 'Director':
        try:
            asesorias = asesorias.filter(docente_id=int(docente_id))
        except ValueError:
            return JsonResponse({'error': 'ID de docente inválido'}, status=400)

    estudiante_id = request.GET.get('estudiante_id')
    if estudiante_id and request.user.rol in ['Director', 'Docente']:
        try:
            est_id = int(estudiante_id)
            # Buscar tanto en asesorías individuales como grupales
            ids_individual = Asesoria.objects.filter(
                estudiante_id=est_id
            ).values_list('id', flat=True)
            ids_grupal = Asesoria.objects.filter(
                grupo_investigacion__estudiantes__id=est_id
            ).values_list('id', flat=True)
            asesorias = asesorias.filter(
                id__in=list(ids_individual) + list(ids_grupal)
            )
        except ValueError:
            return JsonResponse({'error': 'ID de estudiante inválido'}, status=400)

    # ── Ordenar ──────────────────────────────────────────────────────────────
    orden = request.GET.get('orden', '-fecha_solicitud')
    ordenes_validos = [
        'fecha_solicitud', '-fecha_solicitud',
        'bloques_asesoria__bloque_horario__fecha',
        '-bloques_asesoria__bloque_horario__fecha',
        'estado', '-estado',
        'asignatura__nombre', '-asignatura__nombre',
    ]
    asesorias = asesorias.order_by(orden if orden in ordenes_validos else '-fecha_solicitud')

    # ── Paginación ───────────────────────────────────────────────────────────
    try:
        pagina          = int(request.GET.get('pagina', 1))
        items_por_pagina = min(int(request.GET.get('items_por_pagina', 20)), 100)
    except ValueError:
        pagina          = 1
        items_por_pagina = 20

    total_asesorias   = asesorias.distinct().count()
    indice_inicio     = (pagina - 1) * items_por_pagina
    asesorias_paginadas = asesorias.distinct()[indice_inicio: indice_inicio + items_por_pagina]

    # ── Serializar ───────────────────────────────────────────────────────────
    ahora        = timezone.localtime(timezone.now())
    fecha_actual = ahora.date()
    hora_actual  = ahora.time()

    asesorias_data = []

    for asesoria in asesorias_paginadas:
        asesorias_bloques = AsesoriaBloque.objects.filter(
            asesoria=asesoria
        ).select_related('bloque_horario').order_by(
            'bloque_horario__fecha', 'bloque_horario__hora_inicio'
        )

        bloques_data = []
        for asesoria_bloque in asesorias_bloques:
            bloque = asesoria_bloque.bloque_horario
            bloques_data.append({
                'id':          bloque.id,
                'fecha':       bloque.fecha.strftime('%Y-%m-%d'),
                'dia_semana': (
                    bloque.horario.dia
                    if hasattr(bloque, 'horario') and bloque.horario
                    else ''
                ),
                'hora_inicio': bloque.hora_inicio.strftime('%H:%M'),
                'hora_fin':    bloque.hora_fin.strftime('%H:%M'),
                'lugar':       bloque.lugar,
                'asistencia_estudiante_por_docente':  asesoria_bloque.asistencia_estudiante_por_docente,
                'asistencia_docente_por_docente':     asesoria_bloque.asistencia_docente_por_docente,
                'asistencia_docente_por_estudiante':  asesoria_bloque.asistencia_docente_por_estudiante,
                'temas_tratados':   asesoria_bloque.temas_tratados,
                'observaciones':    asesoria_bloque.observaciones,
                'fecha_registro_docente': (
                    asesoria_bloque.fecha_registro_docente.strftime('%Y-%m-%d %H:%M')
                    if asesoria_bloque.fecha_registro_docente else None
                ),
                'fecha_registro_estudiante': (
                    asesoria_bloque.fecha_registro_estudiante.strftime('%Y-%m-%d %H:%M')
                    if asesoria_bloque.fecha_registro_estudiante else None
                ),
                'conflicto_asistencia':            asesoria_bloque.hay_conflicto_asistencia_docente(),
                'estado_asistencia_docente_final': asesoria_bloque.get_estado_asistencia_docente_final(),
            })

        if not bloques_data:
            continue

        primer_bloque = asesorias_bloques.first().bloque_horario
        ultimo_bloque = (
            asesorias_bloques.last().bloque_horario
            if asesorias_bloques.count() > 1
            else primer_bloque
        )

        ha_finalizado = (
            primer_bloque.fecha < fecha_actual
            or (primer_bloque.fecha == fecha_actual and ultimo_bloque.hora_fin < hora_actual)
        )
        en_curso = (
            primer_bloque.fecha == fecha_actual
            and primer_bloque.hora_inicio <= hora_actual <= ultimo_bloque.hora_fin
        )

        estado_mostrar = asesoria.estado
        if asesoria.estado != 'Cancelada':
            if en_curso:
                estado_mostrar = "En curso"
            elif ha_finalizado and asesoria.estado != "Finalizada":
                estado_mostrar = "Finalizada"

        # ── Datos grupales o individuales ────────────────────────────────────
        es_grupal     = asesoria.grupo_investigacion is not None or bool(asesoria.nombre_grupo_historico)
        participantes = _serializar_participantes_asesoria(asesoria)

        # Campo 'estudiante' para compatibilidad con frontend existente
        if asesoria.estudiante:
            estudiante_data = {
                'id':             asesoria.estudiante.id,
                'correo':         asesoria.estudiante.correo,
                'nombre':         asesoria.estudiante.nombre_usuario,
                'semestre':       asesoria.estudiante.semestre,
                'grupo':          asesoria.estudiante.grupo,
            }
        elif participantes:
            p = participantes[0]
            estudiante_data = {
                'id':       p['id'],
                'correo':   p['correo'],
                'nombre':   p['nombre_usuario'],
                'semestre': p['semestre'],
                'grupo':    p['grupo'],
            }
        else:
            estudiante_data = {}

        grupo_data = None
        if asesoria.grupo_investigacion:
            g = asesoria.grupo_investigacion
            grupo_data = {
                'id':              g.id,
                'nombre_proyecto': g.nombre_proyecto or '',
                'estudiantes':     participantes,
            }
        elif asesoria.nombre_grupo_historico:
            grupo_data = {
                'id':              None,
                'nombre_proyecto': asesoria.nombre_grupo_historico + ' (grupo eliminado)',
                'estudiantes':     participantes,
            }

        asesoria_info = {
            'id':            asesoria.id,
            # ── compatibilidad individual ──
            'estudiante':    estudiante_data,
            'docente': {
                'id':             asesoria.docente.id,
                'correo':         asesoria.docente.correo,
                'nombre':         asesoria.docente.nombre_usuario,
                'subtipo_docente': asesoria.docente.subtipo_docente,
            },
            'asignatura': {
                'id':      asesoria.asignatura.id,
                'nombre':  asesoria.asignatura.nombre,
                'semestre': asesoria.asignatura.semestre,
                'area':    asesoria.asignatura.area.nombre,
            },
            'bloques':                    bloques_data,
            'fecha_inicio':               primer_bloque.fecha.strftime('%Y-%m-%d'),
            'hora_inicio_primer_bloque':  primer_bloque.hora_inicio.strftime('%H:%M'),
            'hora_fin_ultimo_bloque':     ultimo_bloque.hora_fin.strftime('%H:%M'),
            'estado':                     estado_mostrar,
            'estado_original':            asesoria.estado,
            'ha_finalizado':              ha_finalizado,
            'en_curso':                   en_curso,
            'fecha_solicitud':            asesoria.fecha_solicitud.strftime('%Y-%m-%d %H:%M'),
            'motivo':                     asesoria.motivo,
            'asistencia_estudiante':      asesoria.asistencia_estudiante,
            'asistencia_docente':         asesoria.asistencia_docente,
            'temas_tratados':             asesoria.temas_tratados,
            'observaciones':              asesoria.observaciones,
            'compromisos':                asesoria.compromisos,
            'comentario':                 asesoria.comentario_calificacion,
            'fecha_comentario': (
                asesoria.fecha_calificacion.strftime('%Y-%m-%d %H:%M')
                if asesoria.fecha_calificacion else None
            ),
            'tiene_comentario':           asesoria.comentario_calificacion is not None,
            'es_un_solo_bloque':          len(bloques_data) == 1,
            # ── cancelación ──
            'motivo_cancelacion':      asesoria.motivo_cancelacion,
            'descripcion_cancelacion': asesoria.descripcion_cancelacion,
            'cancelada_por':           asesoria.cancelada_por,
            'fecha_cancelacion': (
                timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M')
                if asesoria.fecha_cancelacion else None
            ),
            # ── grupales ──
            'es_grupal':                  es_grupal,
            'participantes':              participantes,
            'grupo':                      grupo_data,
        }

        asesorias_data.append(asesoria_info)

    return JsonResponse({
        'asesorias': asesorias_data,
        'paginacion': {
            'total':            total_asesorias,
            'pagina_actual':    pagina,
            'total_paginas':    (total_asesorias + items_por_pagina - 1) // items_por_pagina,
            'items_por_pagina': items_por_pagina,
        },
        'filtros_disponibles': {
            'estados':            [e[0] for e in Asesoria.ESTADOS],
            'estados_asistencia': ['Pendiente', 'No asistió', 'Si asistió'],
        },
    })
@csrf_exempt
def exportar_historial_asesorias(request):
    """
    Exporta el historial de asesorías a un archivo Excel con múltiples hojas:
    - Hoja 1: Asesorías individuales (no grupales)
    - Hojas adicionales: Una por cada grupo de investigación
    """
    if request.method == 'GET':
        if not request.user.is_authenticated or request.user.rol not in ['Director', 'Docente']:
            return JsonResponse({'error': 'No autorizado'}, status=403)

        # ── Consulta base según rol ──────────────────────────────────────────
        if request.user.rol == 'Director':
            asesorias = Asesoria.objects.all()
            if request.user.subtipo_director:
                areas = Area.objects.filter(subtipo_director=request.user.subtipo_director)
                asignaturas = Asignatura.objects.filter(area__in=areas)
                asesorias = asesorias.filter(asignatura__in=asignaturas)
        elif request.user.rol == 'Docente':
            asesorias = Asesoria.objects.filter(docente=request.user)
        else:
            return JsonResponse({'error': 'Rol no autorizado para exportar'}, status=403)

        # ── Filtros ──────────────────────────────────────────────────────────
        fecha_inicio = request.GET.get('fecha_inicio')
        fecha_fin    = request.GET.get('fecha_fin')

        if fecha_inicio:
            try:
                fecha_inicio_obj = datetime.strptime(fecha_inicio, '%Y-%m-%d').date()
                ids_con_fecha = Asesoria.objects.filter(
                    bloques_asesoria__bloque_horario__fecha__gte=fecha_inicio_obj
                ).values_list('id', flat=True)
                asesorias = asesorias.filter(id__in=ids_con_fecha)
            except ValueError:
                return JsonResponse({'error': 'Formato de fecha_inicio inválido. Use YYYY-MM-DD'}, status=400)

        if fecha_fin:
            try:
                fecha_fin_obj = datetime.strptime(fecha_fin, '%Y-%m-%d').date()
                ids_con_fecha = Asesoria.objects.filter(
                    bloques_asesoria__bloque_horario__fecha__lte=fecha_fin_obj
                ).values_list('id', flat=True)
                asesorias = asesorias.filter(id__in=ids_con_fecha)
            except ValueError:
                return JsonResponse({'error': 'Formato de fecha_fin inválido. Use YYYY-MM-DD'}, status=400)

        estado = request.GET.get('estado')
        if estado:
            mapa = {
                'asistio':    'Si asistió',
                'no_asistio': 'No asistió',
                'pendiente':  'Pendiente',
            }
            if estado in mapa:
                ids_asist = Asesoria.objects.filter(
                    bloques_asesoria__asistencia_estudiante_por_docente=mapa[estado]
                ).values_list('id', flat=True)
                asesorias = asesorias.filter(id__in=ids_asist)

        asignatura_id = request.GET.get('asignatura_id')
        if asignatura_id:
            try:
                asesorias = asesorias.filter(asignatura_id=int(asignatura_id))
            except ValueError:
                return JsonResponse({'error': 'ID de asignatura inválido'}, status=400)

        # Filtro por estado de la asesoría (Aprobada, En curso, Finalizada, Cancelada)
        estado_asesoria = request.GET.get('estado_asesoria')
        ESTADOS_VALIDOS_EXCEL = ['Aprobada', 'En curso', 'Finalizada', 'Cancelada']
        if estado_asesoria and estado_asesoria in ESTADOS_VALIDOS_EXCEL:
            asesorias = asesorias.filter(estado=estado_asesoria)

        docente_id = request.GET.get('docente_id')
        if docente_id and request.user.rol == 'Director':
            try:
                asesorias = asesorias.filter(docente_id=int(docente_id))
            except ValueError:
                return JsonResponse({'error': 'ID de docente inválido'}, status=400)

        estudiante_id = request.GET.get('estudiante_id')
        if estudiante_id and request.user.rol in ['Director', 'Docente']:
            try:
                asesorias = asesorias.filter(estudiante_id=int(estudiante_id))
            except ValueError:
                return JsonResponse({'error': 'ID de estudiante inválido'}, status=400)

        asesorias = asesorias.order_by('-fecha_solicitud').distinct()

        # ── Separar asesorías individuales y grupales ────────────────────────
        # Individuales: no pertenecen a grupos de investigación (todos los estados)
        asesorias_individuales = [
            a for a in asesorias
            if a.grupo_investigacion is None and not a.nombre_grupo_historico
        ]

        # Agrupar grupos de investigación — todos los estados
        grupos_dict = {}
        for asesoria in asesorias:
            if asesoria.grupo_investigacion is None and not asesoria.nombre_grupo_historico:
                continue  # solo procesamos grupos aquí
            if asesoria.grupo_investigacion is not None:
                g = asesoria.grupo_investigacion
                key = g.id
                if key not in grupos_dict:
                    grupos_dict[key] = {
                        'nombre': g.nombre_proyecto or f'Grupo {g.id}',
                        'integrantes_str': ', '.join(e.nombre_usuario for e in g.estudiantes.all()),
                        'asesorias': [],
                        'grupo': g,
                    }
                grupos_dict[key]['asesorias'].append(asesoria)
            elif asesoria.nombre_grupo_historico:
                key = f'hist_{asesoria.nombre_grupo_historico}'
                if key not in grupos_dict:
                    participantes = asesoria.participantes_historicos or []
                    grupos_dict[key] = {
                        'nombre': asesoria.nombre_grupo_historico + ' (eliminado)',
                        'integrantes_str': ', '.join(p['nombre_usuario'] for p in participantes),
                        'asesorias': [],
                        'grupo': None,
                    }
                grupos_dict[key]['asesorias'].append(asesoria)

        # ── Estilos comunes ──────────────────────────────────────────────────
        import openpyxl
        from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
        from openpyxl.utils import get_column_letter

        header_font      = Font(name='Arial', size=12, bold=True, color='FFFFFF')
        header_fill      = PatternFill(start_color='366092', end_color='366092', fill_type='solid')
        header_fill_inv  = PatternFill(start_color='1F7A4A', end_color='1F7A4A', fill_type='solid')  # verde para grupales
        centered         = Alignment(horizontal='center', vertical='center', wrap_text=True)
        wrapped          = Alignment(vertical='center', wrap_text=True)
        thin_border      = Border(
            left=Side(style='thin'), right=Side(style='thin'),
            top=Side(style='thin'), bottom=Side(style='thin')
        )

        ENCABEZADOS_IND = [
            'ID Asesoría', 'Fecha Solicitud', 'Estado',
            'Estudiante', 'Correo Estudiante', 'Semestre', 'Grupo',
            'Docente', 'Correo Docente',
            'Asignatura', 'Área',
            'Fecha Bloque', 'Hora Inicio', 'Hora Fin', 'Lugar',
            'Motivo',
            'Asistencia Estudiante (Docente)', 'Asistencia Docente (Docente)', 'Asistencia Docente (Estudiante)',
            'Conflicto Asistencia', 'Estado Final Docente',
            'Fecha Registro Docente', 'Fecha Registro Estudiante',
            'Temas Tratados', 'Observaciones',
            'Compromisos', 'Comentario', 'Fecha Comentario',
            'Número de Bloque', 'Total Bloques',
            # Cancelación
            'Cancelada por', 'Fecha de Cancelación', 'Motivo de Cancelación',
        ]

        ENCABEZADOS_GRP = [
            'ID Asesoría', 'Fecha Solicitud', 'Estado',
            'Proyecto / Grupo', 'Integrantes',
            'Docente', 'Correo Docente',
            'Asignatura', 'Área',
            'Fecha Bloque', 'Hora Inicio', 'Hora Fin', 'Lugar',
            'Motivo',
            'Asistencia Grupo (Docente)', 'Asistencia Docente (Docente)', 'Asistencia Docente (Grupo)',
            'Conflicto Asistencia', 'Estado Final Docente',
            'Fecha Registro Docente', 'Fecha Registro Grupo',
            'Temas Tratados', 'Observaciones',
            'Compromisos', 'Comentario', 'Fecha Comentario',
            'Número de Bloque', 'Total Bloques',
            # Cancelación
            'Cancelada por', 'Fecha de Cancelación', 'Motivo de Cancelación',
        ]

        ANCHOS_IND = {
            1:10, 2:18, 3:12, 4:25, 5:30, 6:10, 7:10,
            8:25, 9:30, 10:25, 11:20, 12:12, 13:10, 14:10,
            15:20, 16:30, 17:20, 18:20, 19:20, 20:15, 21:20,
            22:20, 23:20, 24:40, 25:40, 26:40, 27:40, 28:20,
            29:12, 30:12,
            31:20, 32:22, 33:40,  # Cancelación
        }

        ANCHOS_GRP = {
            1:10, 2:18, 3:12, 4:35, 5:45,
            6:25, 7:30, 8:25, 9:20, 10:12, 11:10, 12:10,
            13:20, 14:30, 15:20, 16:20, 17:20, 18:15, 19:20,
            20:20, 21:20, 22:40, 23:40, 24:40, 25:40, 26:20,
            27:12, 28:12,
            29:20, 30:22, 31:40,  # Cancelación
        }

        tz_local = timezone.get_current_timezone()

        # ── Función auxiliar para escribir encabezados ───────────────────────
        def escribir_encabezados(ws, encabezados, fill):
            for col, header in enumerate(encabezados, 1):
                cell = ws.cell(row=1, column=col, value=header)
                cell.font      = header_font
                cell.fill      = fill
                cell.alignment = centered
                cell.border    = thin_border

        # ── Función auxiliar para ajustar anchos ─────────────────────────────
        def ajustar_anchos(ws, anchos):
            for col_num, width in anchos.items():
                ws.column_dimensions[get_column_letter(col_num)].width = width

        # ── Función auxiliar: escribir filas de una asesoría individual ───────
        def escribir_filas_individual(ws, asesoria, row_num):
            bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha', 'bloque_horario__hora_inicio'
            )
            cantidad = bloques.count()
            if cantidad == 0:
                return row_num

            # Obtener nombre del estudiante (individual o primer participante grupal, pero
            # aquí solo llegamos con asesorías individuales)
            nombre_est = asesoria.estudiante.nombre_usuario if asesoria.estudiante else ''
            correo_est = asesoria.estudiante.correo         if asesoria.estudiante else ''
            semestre   = asesoria.estudiante.semestre       if asesoria.estudiante else ''
            grupo_est  = asesoria.estudiante.grupo          if asesoria.estudiante else ''

            datos_comunes = [
                asesoria.id,
                asesoria.fecha_solicitud.astimezone(tz_local).strftime('%Y-%m-%d %H:%M'),
                asesoria.estado,
                nombre_est, correo_est, semestre, grupo_est,
                asesoria.docente.nombre_usuario,
                asesoria.docente.correo,
                asesoria.asignatura.nombre,
                asesoria.asignatura.area.nombre,
            ]

            for i, ab in enumerate(bloques, 1):
                bloque = ab.bloque_horario
                fila = datos_comunes + [
                    bloque.fecha.strftime('%Y-%m-%d'),
                    bloque.hora_inicio.strftime('%H:%M'),
                    bloque.hora_fin.strftime('%H:%M'),
                    bloque.lugar,
                    asesoria.motivo,
                    ab.asistencia_estudiante_por_docente,
                    ab.asistencia_docente_por_docente,
                    ab.asistencia_docente_por_estudiante,
                    'Sí' if ab.hay_conflicto_asistencia_docente() else 'No',
                    ab.get_estado_asistencia_docente_final(),
                    ab.fecha_registro_docente.astimezone(tz_local).strftime('%Y-%m-%d %H:%M')   if ab.fecha_registro_docente   else '',
                    ab.fecha_registro_estudiante.astimezone(tz_local).strftime('%Y-%m-%d %H:%M') if ab.fecha_registro_estudiante else '',
                    ab.temas_tratados  or '',
                    ab.observaciones   or '',
                    asesoria.compromisos               or '',
                    asesoria.comentario_calificacion   or '',
                    asesoria.fecha_calificacion.astimezone(tz_local).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_calificacion else '',
                    i, cantidad,
                    # Cancelación
                    asesoria.cancelada_por or '',
                    timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_cancelacion else '',
                    (asesoria.descripcion_cancelacion if asesoria.motivo_cancelacion == 'Otro' and asesoria.descripcion_cancelacion
                     else asesoria.motivo_cancelacion or ''),
                ]
                for col, val in enumerate(fila, 1):
                    cell = ws.cell(row=row_num, column=col, value=val)
                    cell.border    = thin_border
                    cell.alignment = wrapped
                row_num += 1

            return row_num

        # ── Función auxiliar: escribir filas de una asesoría grupal ───────────
        def escribir_filas_grupal(ws, asesoria, row_num):
            bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha', 'bloque_horario__hora_inicio'
            )
            cantidad = bloques.count()
            if cantidad == 0:
                return row_num

            g = asesoria.grupo_investigacion
            if g:
                nombre_proyecto = g.nombre_proyecto or f'Grupo ID {g.id}'
                integrantes_str = ' | '.join(
                    f"{e.nombre_usuario} ({e.correo})" for e in g.estudiantes.all()
                )
            else:
                nombre_proyecto = (asesoria.nombre_grupo_historico or 'Grupo eliminado') + ' (eliminado)'
                participantes   = asesoria.participantes_historicos or []
                integrantes_str = ' | '.join(
                    f"{p['nombre_usuario']} ({p['correo']})" for p in participantes
                )

            datos_comunes = [
                asesoria.id,
                asesoria.fecha_solicitud.astimezone(tz_local).strftime('%Y-%m-%d %H:%M'),
                asesoria.estado,
                nombre_proyecto,
                integrantes_str,
                asesoria.docente.nombre_usuario,
                asesoria.docente.correo,
                asesoria.asignatura.nombre,
                asesoria.asignatura.area.nombre,
            ]

            for i, ab in enumerate(bloques, 1):
                bloque = ab.bloque_horario
                fila = datos_comunes + [
                    bloque.fecha.strftime('%Y-%m-%d'),
                    bloque.hora_inicio.strftime('%H:%M'),
                    bloque.hora_fin.strftime('%H:%M'),
                    bloque.lugar,
                    asesoria.motivo,
                    # Asistencia con nomenclatura grupal
                    ab.asistencia_estudiante_por_docente,    # Asistencia Grupo (Docente)
                    ab.asistencia_docente_por_docente,        # Asistencia Docente (Docente)
                    ab.asistencia_docente_por_estudiante,     # Asistencia Docente (Grupo)
                    'Sí' if ab.hay_conflicto_asistencia_docente() else 'No',
                    ab.get_estado_asistencia_docente_final(),
                    ab.fecha_registro_docente.astimezone(tz_local).strftime('%Y-%m-%d %H:%M')    if ab.fecha_registro_docente    else '',
                    ab.fecha_registro_estudiante.astimezone(tz_local).strftime('%Y-%m-%d %H:%M') if ab.fecha_registro_estudiante else '',  # Fecha Registro Grupo
                    ab.temas_tratados or '',
                    ab.observaciones  or '',
                    asesoria.compromisos             or '',
                    asesoria.comentario_calificacion or '',
                    asesoria.fecha_calificacion.astimezone(tz_local).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_calificacion else '',
                    i, cantidad,
                    # Cancelación
                    asesoria.cancelada_por or '',
                    timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_cancelacion else '',
                    (asesoria.descripcion_cancelacion if asesoria.motivo_cancelacion == 'Otro' and asesoria.descripcion_cancelacion
                     else asesoria.motivo_cancelacion or ''),
                ]
                for col, val in enumerate(fila, 1):
                    cell = ws.cell(row=row_num, column=col, value=val)
                    cell.border    = thin_border
                    cell.alignment = wrapped
                row_num += 1

            return row_num

        # ── Construir el libro ────────────────────────────────────────────────
    
        wb = openpyxl.Workbook()

        # ── Hoja 1: Asesorías Individuales ────────────────────────────────────
        ws_ind = wb.active
        ws_ind.title = 'Asesorías Individuales'
        escribir_encabezados(ws_ind, ENCABEZADOS_IND, header_fill)
        ajustar_anchos(ws_ind, ANCHOS_IND)

        row = 2
        for asesoria in asesorias_individuales:
            row = escribir_filas_individual(ws_ind, asesoria, row)

        # ── Hojas adicionales: una por grupo de investigación ─────────────────
        for grupo_key, info in grupos_dict.items():
            nombre = info['nombre']
            # Excel limita los nombres de hoja a 31 caracteres y no permite ciertos caracteres
            titulo_hoja = nombre[:28].replace('/', '-').replace('\\', '-').replace('*', '-') \
                                     .replace('?', '').replace('[', '').replace(']', '') \
                                     .replace(':', '-')
            # Evitar títulos duplicados
            if titulo_hoja in [s.title for s in wb.worksheets]:
                titulo_hoja = f'{titulo_hoja[:24]} ({grupo_key})'

            ws_grp = wb.create_sheet(title=titulo_hoja)
            escribir_encabezados(ws_grp, ENCABEZADOS_GRP, header_fill_inv)
            ajustar_anchos(ws_grp, ANCHOS_GRP)

            # Fila informativa del grupo (fila 2, combinada visualmente)
            ws_grp.row_dimensions[2].height = 30
            info_cell = ws_grp.cell(row=2, column=1,
                value=f'Grupo de Investigación: {nombre}  |  Integrantes: {info["integrantes_str"]}')
            info_cell.font      = Font(name='Arial', size=11, bold=True, color='1F4E79')
            info_cell.alignment = Alignment(vertical='center', wrap_text=True)
            ws_grp.merge_cells(start_row=2, start_column=1,
                               end_row=2,   end_column=len(ENCABEZADOS_GRP))

            row_grp = 3
            for asesoria in info['asesorias']:
                row_grp = escribir_filas_grupal(ws_grp, asesoria, row_grp)

        # ── Respuesta HTTP ────────────────────────────────────────────────────
        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="Historial_Asesorias_Detallado.xlsx"'
        wb.save(response)
        return response

    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def obtener_asesoria(request, asesoria_id):
    """
    Obtiene los detalles completos de una asesoría específica.
    """
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)
    
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Usuario no autenticado'}, status=401)
    
    try:
        # Obtener la asesoría
        asesoria = Asesoria.objects.get(id=asesoria_id)
        
        # Verificar permisos
        es_docente = request.user == asesoria.docente
        es_estudiante = request.user == asesoria.estudiante
        es_admin = request.user.rol in ['Administrador', 'Director']
        
        if not (es_docente or es_estudiante or es_admin):
            return JsonResponse({'error': 'No tiene permisos para ver esta asesoría'}, status=403)
        
        # Obtener todos los bloques asociados a través de AsesoriaBloque
        bloques_asesoria = AsesoriaBloque.objects.filter(asesoria=asesoria).select_related('bloque_horario')
        bloques_data = []
        
        for bloque_asesoria in bloques_asesoria:
            bloque = bloque_asesoria.bloque_horario
            dia_semana = ''
            if bloque.fecha:
                dia_semana = bloque.fecha.strftime('%A')
                dias_semana = {
                    'Monday': 'Lunes',
                    'Tuesday': 'Martes',
                    'Wednesday': 'Miércoles',
                    'Thursday': 'Jueves',
                    'Friday': 'Viernes',
                    'Saturday': 'Sábado',
                    'Sunday': 'Domingo'
                }
                dia_semana = dias_semana.get(dia_semana, dia_semana)
            
            bloques_data.append({
                'id': bloque.id,
                'fecha': bloque.fecha.strftime('%d/%m/%Y') if bloque.fecha else '',
                'dia_semana': dia_semana,
                'hora_inicio': bloque.hora_inicio.strftime('%H:%M') if bloque.hora_inicio else '',
                'hora_fin': bloque.hora_fin.strftime('%H:%M') if bloque.hora_fin else '',
                'lugar': bloque.lugar or 'No especificado',
                # Campos de asistencia específicos del bloque
                'asistencia_estudiante_por_docente': bloque_asesoria.asistencia_estudiante_por_docente,
                'asistencia_docente_por_docente': bloque_asesoria.asistencia_docente_por_docente,
                'asistencia_docente_por_estudiante': bloque_asesoria.asistencia_docente_por_estudiante,
                'temas_tratados': bloque_asesoria.temas_tratados,
                'observaciones': bloque_asesoria.observaciones,
                'fecha_registro_docente': bloque_asesoria.fecha_registro_docente.strftime('%Y-%m-%d %H:%M') if bloque_asesoria.fecha_registro_docente else None,
                'fecha_registro_estudiante': bloque_asesoria.fecha_registro_estudiante.strftime('%Y-%m-%d %H:%M') if bloque_asesoria.fecha_registro_estudiante else None,
                # Métodos del modelo AsesoriaBloque
                'conflicto_asistencia': bloque_asesoria.hay_conflicto_asistencia_docente(),
                'estado_asistencia_docente_final': bloque_asesoria.get_estado_asistencia_docente_final(),
                # Información detallada de conflictos
                'conflictos_detalle': bloque_asesoria.get_conflictos(),
            })
            
        # Verificar si la asesoría ha finalizado
        ha_finalizado = False
        if asesoria.estado == 'Finalizada':
            ha_finalizado = True
        else:
            # Buscar el último bloque basándose en fecha y hora
            ultimo_bloque = bloques_asesoria.select_related('bloque_horario').order_by(
                '-bloque_horario__fecha', 
                '-bloque_horario__hora_fin'
            ).first()
            
            if ultimo_bloque and ultimo_bloque.bloque_horario.fecha:
                from datetime import datetime
                from django.utils import timezone
                
                fecha_hora_fin = datetime.combine(
                    ultimo_bloque.bloque_horario.fecha,
                    ultimo_bloque.bloque_horario.hora_fin
                )
                # Hacer la fecha consciente de la zona horaria
                fecha_hora_fin = timezone.make_aware(fecha_hora_fin)
                if fecha_hora_fin < timezone.now():
                    ha_finalizado = True
        
        # Datos de la asignatura
        asignatura_data = {
            'id': asesoria.asignatura.id,
            'nombre': asesoria.asignatura.nombre,
            'semestre': asesoria.asignatura.get_semestre_display(),  # Usar get_semestre_display()
            'semestre_codigo': asesoria.asignatura.semestre,  # Código del semestre
            'area': {
                'id': asesoria.asignatura.area.id,
                'nombre': asesoria.asignatura.area.nombre,
                'subtipo_director': asesoria.asignatura.area.subtipo_director
            }
        }
        
        # Datos del estudiante
        estudiante_data = {
            'id': asesoria.estudiante.id,
            'nombre': asesoria.estudiante.nombre_usuario,
            'correo': asesoria.estudiante.correo,
            'semestre': asesoria.estudiante.get_semestre_display() if asesoria.estudiante.semestre else None,  # Usar get_semestre_display()
            'semestre_codigo': asesoria.estudiante.semestre,  # Código del semestre
            'grupo': asesoria.estudiante.grupo
        }
        
        # Datos del docente
        docente_data = {
            'id': asesoria.docente.id,
            'nombre': asesoria.docente.nombre_usuario,
            'correo': asesoria.docente.correo,
            'subtipo': asesoria.docente.subtipo_docente
        }
        
        # Datos del periodo
        periodo_data = None
        if asesoria.periodo:
            periodo_data = {
                'id': asesoria.periodo.id,
                'codigo': asesoria.periodo.codigo,
                'fecha_inicio': asesoria.periodo.fecha_inicio.strftime('%d/%m/%Y'),
                'fecha_fin': asesoria.periodo.fecha_fin.strftime('%d/%m/%Y'),
                'activo': asesoria.periodo.activo
            }
        
        # Construir objeto de respuesta completo
        asesoria_data = {
            'id': asesoria.id,
            'estado': asesoria.estado,
            'fecha_solicitud': asesoria.fecha_solicitud.strftime('%d/%m/%Y %H:%M'),
            'motivo': asesoria.motivo,
            #'comentarios': asesoria.comentarios,
            'ha_finalizado': ha_finalizado,
            
            # Campos de asistencia general (estados calculados automáticamente)
            'asistencia_estudiante': asesoria.asistencia_estudiante,
            'asistencia_docente': asesoria.asistencia_docente,
            
            # Información de los bloques
            'bloques': bloques_data,
            'total_bloques': len(bloques_data),
            
            # Campos de contenido general de la asesoría
            'temas_tratados': asesoria.temas_tratados,
            'observaciones': asesoria.observaciones,
            'compromisos': asesoria.compromisos,
            
            'comentario': asesoria.comentario_calificacion,
            'fecha_comentario': asesoria.fecha_calificacion.strftime('%Y-%m-%d %H:%M') if asesoria.fecha_calificacion else None,
            'tiene_comentario': asesoria.comentario_calificacion is not None,
            
            # Datos relacionados
            'asignatura': asignatura_data,
            'estudiante': estudiante_data,
            'docente': docente_data,
            'periodo': periodo_data,
            
            # Información adicional sobre el bloque principal (para compatibilidad)
            'bloque_principal': {
                'id': asesoria.bloque_horario.id,
                'fecha': asesoria.bloque_horario.fecha.strftime('%d/%m/%Y') if asesoria.bloque_horario.fecha else '',
                'hora_inicio': asesoria.bloque_horario.hora_inicio.strftime('%H:%M') if asesoria.bloque_horario.hora_inicio else '',
                'hora_fin': asesoria.bloque_horario.hora_fin.strftime('%H:%M') if asesoria.bloque_horario.hora_fin else '',
                'lugar': asesoria.bloque_horario.lugar or 'No especificado'
            }
        }
        
        return JsonResponse(asesoria_data)
        
    except Asesoria.DoesNotExist:
        return JsonResponse({'error': 'Asesoría no encontrada'}, status=404)
    except Exception as e:
        import traceback
        traceback.print_exc()  # Para debugging
        return JsonResponse({'error': f'Error interno: {str(e)}'}, status=500)



def finalizar_asesorias_pasadas():
    """
    Marca las asesorías aprobadas como finalizadas cuando su fecha y hora de fin han pasado.
    Considera tanto la fecha como la hora para determinar si una asesoría debe finalizarse.
    """
    # Ajuste explícito a UTC-5 Colombia, independiente de la config de Django
    ahora_utc = timezone.now()
    ahora_local = ahora_utc - timedelta(hours=5)
    fecha_actual = ahora_local.date()
    hora_actual = ahora_local.time()
    
    # Asesorías que deben finalizarse (con último bloque ya pasado)
    asesorias_para_actualizar = Asesoria.objects.filter(
        estado__in=['Aprobada', 'En curso'],
        bloques_horario__fecha__lte=fecha_actual
    ).distinct()
    
    for asesoria in asesorias_para_actualizar:
        # Obtener el último bloque de la asesoría
        ultimo_bloque = asesoria.bloques_horario.order_by('-fecha', '-hora_fin').first()
        
        if ultimo_bloque:
            # Verificar si la asesoría ya finalizó
            if (ultimo_bloque.fecha < fecha_actual) or \
               (ultimo_bloque.fecha == fecha_actual and ultimo_bloque.hora_fin <= hora_actual):
                asesoria.estado = 'Finalizada'
                asesoria.save()
            # Verificar si está en curso
            elif (ultimo_bloque.fecha == fecha_actual and 
                  ultimo_bloque.hora_inicio <= hora_actual < ultimo_bloque.hora_fin):
                asesoria.estado = 'En curso'
                asesoria.save()
                
# ─── Función auxiliar reutilizable ───────────────────────────────────────────
def _get_asesorias_finalizadas_docente(docente, periodo_obj=None):
    """
    Retorna las asesorías finalizadas de un docente,
    opcionalmente filtradas por periodo.
    """
    qs = Asesoria.objects.filter(
        docente=docente,
        estado='Finalizada'
    ).distinct()
    if periodo_obj:
        qs = qs.filter(periodo=periodo_obj)
    return qs
 
 
def _get_todas_asesorias_docente(docente, periodo_obj=None):
    """
    Retorna todas las asesorias de un docente (todos los estados),
    opcionalmente filtradas por periodo.
    """
    qs = Asesoria.objects.filter(docente=docente).distinct()
    if periodo_obj:
        qs = qs.filter(periodo=periodo_obj)
    return qs


# ─── generar_reporte_asesoria_docente (REEMPLAZA la versión anterior) ─────────
@login_required
def generar_reporte_asesoria_docente(request, docente_id):
    """
    Genera reporte(s) DOCX para un docente específico (seleccionado por el director).
    - Si sólo hay asesorías normales → devuelve 1 .docx  (plantilla 1.docx)
    - Si sólo hay asesorías de investigación → devuelve 1 .docx por grupo
      (plantilla 3.docx); si hay varios grupos → .zip
    - Si hay ambos tipos → .zip con todos los .docx
    Solo directores pueden invocar esta vista.
    """
    if not request.user.is_authenticated or request.user.rol != 'Director':
        return HttpResponse("No autorizado. Solo directores pueden generar reportes.", status=403)
 
    docente = get_object_or_404(Usuario, id=docente_id, rol='Docente')
 
    # ── Verificar que el docente pertenezca al área del director ──────────────
    if request.user.subtipo_director:
        mapeo = {
            "Director de Ing.Sistemas":   "Docente de Ing.Sistemas",
            "Director de Ing.Electrónica": "Docente de Ing.Electrónica",
            "Director de Humanidades":    "Docente de Humanidades",
            "Director de Idiomas":        "Docente de Idiomas",
            "Director de Ciencias Básicas": "Docente de Ciencias Básicas",
        }
        subtipo_esperado = mapeo.get(request.user.subtipo_director, "")
        if not subtipo_esperado:
            return HttpResponse("Error: No se pudo determinar el tipo de docente permitido.", status=400)
        if docente.subtipo_docente != subtipo_esperado:
            return HttpResponse("No autorizado. El docente no pertenece a su área.", status=403)
    else:
        return HttpResponse("Error: El director no tiene un subtipo asignado.", status=400)
 
    # ── Período ───────────────────────────────────────────────────────────────
    periodo_seleccionado = request.GET.get('periodo')
    periodo_obj = _resolver_periodo(periodo_seleccionado)
    if isinstance(periodo_obj, HttpResponse):
        return periodo_obj
    periodo_codigo = periodo_obj.codigo if periodo_obj else timezone.now().strftime("%Y-%d")
 
    # ── Asesorías ─────────────────────────────────────────────────────────────
    asesorias = _get_asesorias_finalizadas_docente(docente, periodo_obj)
 
    asesorias_normales      = asesorias.exclude(asignatura__area__nombre__icontains='investigac')
    asesorias_investigacion = asesorias.filter(asignatura__area__nombre__icontains='investigac')

    tiene_normales      = asesorias_normales.exists()
    tiene_investigacion = asesorias_investigacion.exists()

    if not tiene_normales and not tiene_investigacion:
        return HttpResponse(
            "No se encontraron asesorías finalizadas para este docente en el período seleccionado.",
            status=404,
        )
 
    fecha_ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    nombre_base = docente.nombre_usuario.replace(' ', '_')
 
    return _construir_respuesta_docx(
        docente, periodo_codigo,
        asesorias_normales, asesorias_investigacion,
        tiene_normales, tiene_investigacion,
        nombre_base, fecha_ts,
    )
 
 
# ─── generar_reporte_todos_docentes ──────────────────────────────────────────
@login_required
def generar_reporte_todos_docentes(request):
    """
    Genera un .zip con un sub-.zip por cada docente del área del director.
    Cada sub-.zip (o .docx si el docente solo tiene un tipo de asesorías) contiene:
      - reporte normal (plantilla 1.docx)
      - reporte(s) de investigación (plantilla 3.docx)
    Solo directores pueden invocar esta vista.
    """
    if not request.user.is_authenticated or request.user.rol != 'Director':
        return HttpResponse("No autorizado. Solo directores pueden generar reportes.", status=403)
 
    if not request.user.subtipo_director:
        return HttpResponse("Error: El director no tiene un subtipo asignado.", status=400)
 
    mapeo_subtipo = {
        "Director de Ing.Sistemas":     "Docente de Ing.Sistemas",
        "Director de Ing.Electrónica":  "Docente de Ing.Electrónica",
        "Director de Humanidades":      "Docente de Humanidades",
        "Director de Idiomas":          "Docente de Idiomas",
        "Director de Ciencias Básicas": "Docente de Ciencias Básicas",
    }
    subtipo_docente = mapeo_subtipo.get(request.user.subtipo_director, "")
    if not subtipo_docente:
        return HttpResponse("Error: No se pudo determinar el tipo de docentes del área.", status=400)
 
    # ── Período ───────────────────────────────────────────────────────────────
    periodo_seleccionado = request.GET.get('periodo')
    periodo_obj = _resolver_periodo(periodo_seleccionado)
    if isinstance(periodo_obj, HttpResponse):
        return periodo_obj
    periodo_codigo = periodo_obj.codigo if periodo_obj else timezone.now().strftime("%Y-%d")
 
    # ── Docentes del área ─────────────────────────────────────────────────────
    if periodo_obj:
        usuarios_periodo = UsuarioPeriodo.objects.filter(
            periodo=periodo_obj,
            rol='Docente',
            subtipo_docente=subtipo_docente,
            activo=True,
        ).select_related('usuario')
        docentes = [up.usuario for up in usuarios_periodo]
    else:
        docentes = list(Usuario.objects.filter(
            rol='Docente',
            subtipo_docente=subtipo_docente,
        ).order_by('nombre_usuario'))
 
    if not docentes:
        return HttpResponse(
            "No se encontraron docentes en su área para el período seleccionado.",
            status=404,
        )
 
    fecha_ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_principal = io.BytesIO()
 
    with zipfile.ZipFile(zip_principal, 'w', zipfile.ZIP_DEFLATED) as zf_principal:
        for docente in docentes:
            asesorias = _get_asesorias_finalizadas_docente(docente, periodo_obj)
            asesorias_normales      = asesorias.exclude(asignatura__area__nombre__icontains='investigac')
            asesorias_investigacion = asesorias.filter(asignatura__area__nombre__icontains='investigac')
 
            tiene_normales      = asesorias_normales.exists()
            tiene_investigacion = asesorias_investigacion.exists()
 
            if not tiene_normales and not tiene_investigacion:
                continue  # Docente sin asesorías finalizadas → se omite
 
            nombre_base = docente.nombre_usuario.replace(' ', '_')
 
            # Generar contenido del docente
            archivos = _generar_archivos_docente(
                docente, periodo_codigo,
                asesorias_normales, asesorias_investigacion,
                tiene_normales, tiene_investigacion,
                nombre_base,
            )
 
            # Todos los archivos van directamente en la carpeta del docente
            for nombre_archivo, contenido in archivos:
                zf_principal.writestr(
                    f"{nombre_base}/{nombre_archivo}",
                    contenido,
                )
 
    zip_principal.seek(0)
    nombre_zip = f"Reportes_Todos_Docentes_{fecha_ts}.zip"
    response = HttpResponse(zip_principal.read(), content_type='application/zip')
    response['Content-Disposition'] = f'attachment; filename="{nombre_zip}"'
    return response
 
 
# ─── exportar_historial_asesorias_director ────────────────────────────────────
@login_required
def exportar_historial_asesorias_director(request):
    """
    Exporta a Excel las asesorías finalizadas de un docente (o de todos)
    para el período seleccionado.
    - Docente específico → 1 archivo .xlsx
    - Todos los docentes → 1 .zip con un .xlsx por docente
 
    Estructura del .xlsx:
      Hoja 1 — Asesorías individuales (no de investigación)
      Hoja N — Una hoja por cada grupo de investigación
    """
    if not request.user.is_authenticated or request.user.rol != 'Director':
        return JsonResponse({'error': 'No autorizado. Solo directores pueden exportar.'}, status=403)
 
    if not request.user.subtipo_director:
        return JsonResponse({'error': 'El director no tiene un subtipo asignado.'}, status=400)
 
    mapeo_subtipo = {
        "Director de Ing.Sistemas":     "Docente de Ing.Sistemas",
        "Director de Ing.Electrónica":  "Docente de Ing.Electrónica",
        "Director de Humanidades":      "Docente de Humanidades",
        "Director de Idiomas":          "Docente de Idiomas",
        "Director de Ciencias Básicas": "Docente de Ciencias Básicas",
    }
    subtipo_docente_area = mapeo_subtipo.get(request.user.subtipo_director, "")
    if not subtipo_docente_area:
        return JsonResponse({'error': 'No se pudo determinar el área.'}, status=400)
 
    # ── Período ───────────────────────────────────────────────────────────────
    periodo_seleccionado = request.GET.get('periodo')
    periodo_obj = _resolver_periodo(periodo_seleccionado)
    if isinstance(periodo_obj, HttpResponse):
        return periodo_obj
 
    # ── ¿Docente específico o todos? ──────────────────────────────────────────
    docente_id = request.GET.get('docente_id')
 
    if docente_id and docente_id != 'todos':
        try:
            docente = get_object_or_404(Usuario, id=int(docente_id), rol='Docente')
        except (ValueError, TypeError):
            return JsonResponse({'error': 'ID de docente inválido.'}, status=400)
 
        if docente.subtipo_docente != subtipo_docente_area:
            return JsonResponse({'error': 'El docente no pertenece a su área.'}, status=403)
 
        asesorias = _get_todas_asesorias_docente(docente, periodo_obj)
        if not asesorias.exists():
            return JsonResponse({'error': 'No hay asesorías para este docente.'}, status=404)
 
        wb = _construir_excel_docente(docente, asesorias)
        output = io.BytesIO()
        wb.save(output)
        output.seek(0)
 
        nombre = f"Historial_{docente.nombre_usuario.replace(' ', '_')}.xlsx"
        response = HttpResponse(
            output.read(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = f'attachment; filename="{nombre}"'
        return response
 
    else:
        # ── Todos los docentes → .zip ─────────────────────────────────────────
        if periodo_obj:
            ups = UsuarioPeriodo.objects.filter(
                periodo=periodo_obj, rol='Docente',
                subtipo_docente=subtipo_docente_area, activo=True,
            ).select_related('usuario')
            docentes = [up.usuario for up in ups]
        else:
            docentes = list(Usuario.objects.filter(
                rol='Docente', subtipo_docente=subtipo_docente_area,
            ).order_by('nombre_usuario'))
 
        if not docentes:
            return JsonResponse({'error': 'No se encontraron docentes en su área.'}, status=404)
 
        fecha_ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        zip_buf = io.BytesIO()
 
        with zipfile.ZipFile(zip_buf, 'w', zipfile.ZIP_DEFLATED) as zf:
            for docente in docentes:
                asesorias = _get_todas_asesorias_docente(docente, periodo_obj)
                if not asesorias.exists():
                    continue
                wb = _construir_excel_docente(docente, asesorias)
                xlsx_buf = io.BytesIO()
                wb.save(xlsx_buf)
                xlsx_buf.seek(0)
                nombre_archivo = f"Historial_{docente.nombre_usuario.replace(' ', '_')}.xlsx"
                zf.writestr(nombre_archivo, xlsx_buf.read())
 
        zip_buf.seek(0)
        nombre_zip = f"Historial_Excel_Todos_{fecha_ts}.zip"
        response = HttpResponse(zip_buf.read(), content_type='application/zip')
        response['Content-Disposition'] = f'attachment; filename="{nombre_zip}"'
        return response
 
 
# ─────────────────────────────────────────────────────────────────────────────
#  HELPERS PRIVADOS
# ─────────────────────────────────────────────────────────────────────────────
 
def _resolver_periodo(periodo_codigo):
    """
    Recibe un string de código de periodo.
    Retorna el objeto Periodo, o None si no se especificó y no hay activo,
    o HttpResponse de error si no existe.
    """
    if not periodo_codigo:
        return Periodo.objects.filter(activo=True).first()
    try:
        return Periodo.objects.get(codigo=periodo_codigo)
    except Periodo.DoesNotExist:
        return HttpResponse(f"Período '{periodo_codigo}' no encontrado.", status=400)


def _nombre_archivo_seguro(nombre, max_len=50):
    """
    Convierte un nombre de proyecto en un fragmento seguro para nombres de archivo:
    - Elimina acentos (á→a, é→e, ñ→n, etc.)
    - Reemplaza espacios por guiones bajos
    - Trunca a max_len caracteres para evitar rutas largas en Windows (límite ~260)
    """
    import unicodedata
    normalizado = unicodedata.normalize('NFKD', nombre)
    sin_acentos = ''.join(c for c in normalizado if not unicodedata.combining(c))
    limpio = sin_acentos.replace(' ', '_')
    return limpio[:max_len]


def _generar_archivos_docente(
    docente, periodo_codigo,
    asesorias_normales, asesorias_investigacion,
    tiene_normales, tiene_investigacion,
    nombre_base,
):
    """
    Devuelve una lista de tuplas (nombre_archivo: str, contenido: bytes).
    Puede devolver 1 o N archivos .docx.
    """
    archivos = []
 
    if tiene_normales:
        doc = _construir_doc_director_normal(asesorias_normales, docente, periodo_codigo)
        buf = io.BytesIO()
        doc.save(buf)
        buf.seek(0)
        archivos.append((f"Reporte_Normal_{nombre_base}.docx", buf.read()))
 
    if tiene_investigacion:
        vistos = set()

        # Grupos activos
        grupos_ids = asesorias_investigacion.filter(
            grupo_investigacion__isnull=False
        ).values_list('grupo_investigacion', flat=True).distinct()
        for grupo in GrupoInvestigacion.objects.filter(id__in=grupos_ids):
            asesorias_grupo = asesorias_investigacion.filter(grupo_investigacion=grupo)
            doc = _construir_doc_investigacion(grupo, asesorias_grupo, docente, periodo_codigo)
            buf = io.BytesIO()
            doc.save(buf)
            buf.seek(0)
            nombre_proyecto = _nombre_archivo_seguro(grupo.nombre_proyecto or f"Grupo_{grupo.id}")
            archivos.append((f"Reporte_Investigacion_{nombre_proyecto}.docx", buf.read()))
            vistos.add(grupo.id)

        # Grupos históricos (eliminados)
        for asesoria in asesorias_investigacion.filter(
            grupo_investigacion__isnull=True,
            nombre_grupo_historico__isnull=False,
        ).exclude(nombre_grupo_historico='').order_by('nombre_grupo_historico', 'id'):
            clave = asesoria.nombre_grupo_historico
            if clave in vistos:
                continue
            vistos.add(clave)
            asesorias_grupo = asesorias_investigacion.filter(nombre_grupo_historico=clave)
            historico_info = {
                'nombre': clave,
                'participantes': asesoria.participantes_historicos or [],
            }
            doc = _construir_doc_investigacion(
                None, asesorias_grupo, docente, periodo_codigo,
                historico_info=historico_info,
            )
            buf = io.BytesIO()
            doc.save(buf)
            buf.seek(0)
            nombre_proyecto = _nombre_archivo_seguro(clave)
            archivos.append((f"Reporte_Investigacion_{nombre_proyecto}.docx", buf.read()))

    return archivos
 
 
def _construir_respuesta_docx(
    docente, periodo_codigo,
    asesorias_normales, asesorias_investigacion,
    tiene_normales, tiene_investigacion,
    nombre_base, fecha_ts,
):
    """
    Construye la HttpResponse adecuada:
      - 1 .docx  si solo hay un tipo y un grupo
      - 1 .zip   en cualquier otro caso
    """
    archivos = _generar_archivos_docente(
        docente, periodo_codigo,
        asesorias_normales, asesorias_investigacion,
        tiene_normales, tiene_investigacion,
        nombre_base,
    )
 
    if len(archivos) == 1:
        nombre_archivo, contenido = archivos[0]
        response = HttpResponse(
            contenido,
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        response['Content-Disposition'] = f'attachment; filename="{nombre_archivo}"'
        return response
 
    # Varios archivos → .zip
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, 'w', zipfile.ZIP_DEFLATED) as zf:
        for nombre_archivo, contenido in archivos:
            zf.writestr(nombre_archivo, contenido)
    zip_buf.seek(0)
    nombre_zip = f"Reportes_{nombre_base}_{fecha_ts}.zip"
    response = HttpResponse(zip_buf.read(), content_type='application/zip')
    response['Content-Disposition'] = f'attachment; filename="{nombre_zip}"'
    return response
 
 
def _construir_doc_director_normal(asesorias, docente, periodo_seleccionado):
    """
    Construye el doc Word usando la plantilla 1.docx (asesorías normales),
    equivalente a la plantilla que usa generar_reporte_asesoria_docente original.
    Se basa en _construir_doc_normal pero usando la plantilla 1.docx.
    """
    subtipo = docente.subtipo_docente or ""
    mapeo_programa = {
        "Docente de Humanidades":    "Ingeniería de sistemas - Humanidades",
        "Docente de Idiomas":        "Ingeniería de sistemas - Idiomas",
        "Docente de Ciencias Básicas": "Ingeniería de sistemas - Ciencias Básicas",
    }
    programa_academico = mapeo_programa.get(subtipo, "")
    if not programa_academico:
        subtipo_lower = subtipo.lower()
        if "sistemas" in subtipo_lower:
            programa_academico = "Ingeniería de Sistemas"
        elif "electrónica" in subtipo_lower or "electronica" in subtipo_lower:
            programa_academico = "Ingeniería Electrónica"
        else:
            programa_academico = "Programa no especificado"
 
    template_path = os.path.join(settings.BASE_DIR, 'templates', 'reportes', '1.docx')
    doc = Document(template_path)
 
    # Tabla de encabezado (tabla 0)
    if len(doc.tables) >= 1:
        info_table = doc.tables[0]
        if len(info_table.rows) >= 1:
            row_cells = info_table.rows[0].cells
            if len(row_cells) > 1:
                row_cells[1].text = docente.nombre_usuario
            if len(row_cells) > 3:
                row_cells[3].text = programa_academico
            if len(row_cells) > 5:
                row_cells[5].text = periodo_seleccionado
 
    # Tabla de asesorías (tabla 1)
    if len(doc.tables) >= 2:
        table = doc.tables[1]
        contador_fila = 1
 
        def get_primer_bloque_key(asesoria):
            primer = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha', 'bloque_horario__hora_inicio'
            ).first()
            return (primer.bloque_horario.fecha, primer.bloque_horario.hora_inicio) if primer else (date.max, time.max)
 
        asesorias_ordenadas = sorted(asesorias, key=get_primer_bloque_key)
 
        for asesoria in asesorias_ordenadas:
            bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha', 'bloque_horario__hora_inicio'
            )
 
            if not bloques.exists():
                row = table.add_row()
                cells = row.cells
                if len(cells) > 0: cells[0].text = str(contador_fila)
                if len(cells) > 1: cells[1].text = "N/A"
                if len(cells) > 2: cells[2].text = "N/A"
                if len(cells) > 3: cells[3].text = "N/A"
                if len(cells) > 4: cells[4].text = asesoria.estudiante.nombre_usuario if asesoria.estudiante else "N/A"
                if len(cells) > 5: cells[5].text = str(asesoria.estudiante.semestre) if asesoria.estudiante and asesoria.estudiante.semestre else "N/A"
                if len(cells) > 6: cells[6].text = asesoria.temas_tratados or "No especificado"
                if len(cells) > 7: cells[7].text = "Pendiente"
                if len(cells) > 8: cells[8].text = "Pendiente"
                if len(cells) > 9: cells[9].text = "Pendiente"
                if len(cells) > 10: cells[10].text = asesoria.comentario_calificacion or ""
                contador_fila += 1
                continue
 
            for ab in bloques:
                bloque = ab.bloque_horario
                row = table.add_row()
                cells = row.cells
                if len(cells) > 0: cells[0].text = str(contador_fila)
                if len(cells) > 1: cells[1].text = bloque.fecha.strftime('%d/%m/%Y')
                if len(cells) > 2: cells[2].text = bloque.hora_inicio.strftime('%H:%M')
                if len(cells) > 3: cells[3].text = bloque.hora_fin.strftime('%H:%M')
                if len(cells) > 4: cells[4].text = asesoria.estudiante.nombre_usuario if asesoria.estudiante else "N/A"
                if len(cells) > 5: cells[5].text = str(asesoria.estudiante.semestre) if asesoria.estudiante and asesoria.estudiante.semestre else "N/A"
                temas = ab.temas_tratados or asesoria.temas_tratados or "No especificado"
                if len(cells) > 6: cells[6].text = temas
                asist_est = ab.asistencia_estudiante_por_docente
                if len(cells) > 7:
                    cells[7].text = "Sí" if asist_est == 'Si asistió' else ("No" if asist_est == 'No asistió' else "Pendiente")
                asist_doc_doc = ab.asistencia_docente_por_docente
                if len(cells) > 8:
                    cells[8].text = "Sí" if asist_doc_doc == 'Si asistió' else ("No" if asist_doc_doc == 'No asistió' else "Pendiente")
                asist_doc_est = ab.asistencia_docente_por_estudiante
                if len(cells) > 9:
                    cells[9].text = "Sí" if asist_doc_est == 'Si asistió' else ("No" if asist_doc_est == 'No asistió' else "Pendiente")
                if len(cells) > 10: cells[10].text = asesoria.comentario_calificacion or ""
                contador_fila += 1
 
    return doc
 
 
def _construir_excel_docente(docente, asesorias):
    """
    Construye un Workbook de openpyxl con:
      - Hoja 1: Asesorías Individuales (no investigación)
      - Hoja por cada grupo de investigación
    """
    import openpyxl
    from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
    from openpyxl.utils import get_column_letter
 
    # ── Estilos ───────────────────────────────────────────────────────────────
    header_font     = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
    header_fill     = PatternFill(start_color='2E5DA6', end_color='2E5DA6', fill_type='solid')
    header_fill_inv = PatternFill(start_color='1F6B3B', end_color='1F6B3B', fill_type='solid')
    centered        = Alignment(horizontal='center', vertical='center', wrap_text=True)
    wrapped         = Alignment(vertical='center', wrap_text=True)
    thin = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin'),
    )
 
    ENCABEZADOS_IND = [
        'N°', 'ID Asesoría', 'Fecha Solicitud', 'Estado',
        'Estudiante', 'Correo Estudiante', 'Semestre',
        'Asignatura', 'Área',
        'Fecha Bloque', 'Hora Inicio', 'Hora Fin',
        'Temas Tratados',
        'Asist. Estudiante (Docente)', 'Asist. Docente (Docente)', 'Asist. Docente (Estudiante)',
        'Comentario', 'N° Bloque', 'Total Bloques',
        'Cancelada por', 'Fecha de Cancelación', 'Motivo de Cancelación',
    ]
 
    ENCABEZADOS_INV = [
        'N°', 'ID Asesoría', 'Fecha Solicitud', 'Estado',
        'Proyecto / Grupo', 'Integrantes',
        'Asignatura', 'Área',
        'Fecha Bloque', 'Hora Inicio', 'Hora Fin',
        'Temas Tratados', 'Observaciones', 'Compromisos',
        'Asist. Grupo (Docente)', 'Asist. Docente (Docente)', 'Asist. Docente (Grupo)',
        'Comentario', 'N° Bloque', 'Total Bloques',
        'Cancelada por', 'Fecha de Cancelación', 'Motivo de Cancelación',
    ]
 
    ANCHOS_IND = [5, 10, 18, 12, 28, 30, 10, 25, 20, 12, 10, 10, 40, 22, 22, 22, 35, 10, 12, 18, 20, 40]
    ANCHOS_INV = [5, 10, 18, 12, 35, 45, 25, 20, 12, 10, 10, 40, 40, 40, 22, 22, 22, 35, 10, 12, 18, 20, 40]
 
    tz_local = timezone.get_current_timezone()
 
    def escribir_encabezados(ws, encabezados, fill, anchos):
        ws.row_dimensions[1].height = 32
        for col, (header, width) in enumerate(zip(encabezados, anchos), 1):
            cell = ws.cell(row=1, column=col, value=header)
            cell.font = header_font
            cell.fill = fill
            cell.alignment = centered
            cell.border = thin
            ws.column_dimensions[get_column_letter(col)].width = width
 
    def _asistencia(valor):
        if valor == 'Si asistió': return 'Asistió'
        if valor == 'No asistió': return 'No asistió'
        return 'Pendiente'
 
    import types as _types

    def _bloques_con_datos(asesoria):
        """
        Devuelve todos los bloques de una asesoria como objetos con interfaz
        AsesoriaBloque. Si la asesoria solo tiene bloque principal en FK
        (ningun AsesoriaBloque), crea un objeto sintetico para no omitirla.
        """
        bloques = list(AsesoriaBloque.objects.filter(
            asesoria=asesoria
        ).select_related('bloque_horario').order_by(
            'bloque_horario__fecha', 'bloque_horario__hora_inicio'
        ))
        if not bloques and asesoria.bloque_horario_id:
            ab_sintetico = _types.SimpleNamespace(
                bloque_horario=asesoria.bloque_horario,
                temas_tratados=asesoria.temas_tratados,
                observaciones=asesoria.observaciones,
                asistencia_estudiante_por_docente='Pendiente',
                asistencia_docente_por_docente='Pendiente',
                asistencia_docente_por_estudiante='Pendiente',
            )
            bloques = [ab_sintetico]
        return bloques

    wb = openpyxl.Workbook()
 
    # ─── Hoja individuales ────────────────────────────────────────────────────
    ws_ind = wb.active
    ws_ind.title = 'Asesorías Individuales'
    escribir_encabezados(ws_ind, ENCABEZADOS_IND, header_fill, ANCHOS_IND)
 
    asesorias_ind = asesorias.exclude(asignatura__area__nombre__icontains='investigac')
    row_ind = 2
    n_ind = 1
 
    for asesoria in asesorias_ind.order_by('fecha_solicitud', 'id'):
        bloques = _bloques_con_datos(asesoria)
        total = len(bloques)
        if total == 0:
            continue
 
        for idx, ab in enumerate(bloques, 1):
            bloque = ab.bloque_horario
            fila = [
                n_ind,
                asesoria.id,
                asesoria.fecha_solicitud.astimezone(tz_local).strftime('%Y-%m-%d %H:%M'),
                asesoria.estado,
                asesoria.estudiante.nombre_usuario if asesoria.estudiante else '',
                asesoria.estudiante.correo         if asesoria.estudiante else '',
                asesoria.estudiante.semestre       if asesoria.estudiante else '',
                asesoria.asignatura.nombre         if asesoria.asignatura else '',
                asesoria.asignatura.area.nombre    if asesoria.asignatura and asesoria.asignatura.area else '',
                bloque.fecha.strftime('%Y-%m-%d'),
                bloque.hora_inicio.strftime('%H:%M'),
                bloque.hora_fin.strftime('%H:%M'),
                ab.temas_tratados or asesoria.temas_tratados or '',
                _asistencia(ab.asistencia_estudiante_por_docente),
                _asistencia(ab.asistencia_docente_por_docente),
                _asistencia(ab.asistencia_docente_por_estudiante),
                asesoria.comentario_calificacion or '',
                idx,
                total,
                asesoria.cancelada_por or '',
                timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_cancelacion else '',
                (asesoria.descripcion_cancelacion if asesoria.motivo_cancelacion == 'Otro' and asesoria.descripcion_cancelacion else asesoria.motivo_cancelacion or '') if asesoria.estado == 'Cancelada' else '',
            ]
            for col, val in enumerate(fila, 1):
                cell = ws_ind.cell(row=row_ind, column=col, value=val)
                cell.border = thin
                cell.alignment = wrapped
            row_ind += 1
            n_ind += 1
 
    # ─── Hojas por grupo de investigación (activos e históricos) ─────────────
    asesorias_inv_base = asesorias.filter(asignatura__area__nombre__icontains='investigac')

    # Construir dict de grupos: clave → {nombre, integrantes_str, asesorias}
    grupos_inv_dict = {}

    # Grupos activos
    for asesoria in asesorias_inv_base.filter(grupo_investigacion__isnull=False):
        g = asesoria.grupo_investigacion
        key = f'activo_{g.id}'
        if key not in grupos_inv_dict:
            grupos_inv_dict[key] = {
                'nombre': g.nombre_proyecto or f'Grupo ID {g.id}',
                'integrantes_str': ', '.join(e.nombre_usuario for e in g.estudiantes.all()),
                'asesorias': [],
            }
        grupos_inv_dict[key]['asesorias'].append(asesoria)

    # Grupos históricos (eliminados)
    for asesoria in asesorias_inv_base.filter(
        grupo_investigacion__isnull=True, nombre_grupo_historico__isnull=False
    ).exclude(nombre_grupo_historico=''):
        key = f'hist_{asesoria.nombre_grupo_historico}'
        if key not in grupos_inv_dict:
            participantes = asesoria.participantes_historicos or []
            grupos_inv_dict[key] = {
                'nombre': asesoria.nombre_grupo_historico + ' (eliminado)',
                'integrantes_str': ', '.join(p['nombre_usuario'] for p in participantes),
                'asesorias': [],
            }
        grupos_inv_dict[key]['asesorias'].append(asesoria)

    for grupo_key, ginfo in grupos_inv_dict.items():
        nombre_hoja = ginfo['nombre'][:28]
        nombre_hoja = nombre_hoja.replace('/', '-').replace('\\', '-').replace('*', '').replace('?', '').replace('[', '').replace(']', '').replace(':', '-')
        if nombre_hoja in [s.title for s in wb.worksheets]:
            nombre_hoja = f'{nombre_hoja[:24]} ({grupo_key[-4:]})'

        ws_inv = wb.create_sheet(title=nombre_hoja)
        escribir_encabezados(ws_inv, ENCABEZADOS_INV, header_fill_inv, ANCHOS_INV)

        info_text = f'Proyecto: {ginfo["nombre"]}  |  Integrantes: {ginfo["integrantes_str"]}'
        ws_inv.row_dimensions[2].height = 28
        info_cell = ws_inv.cell(row=2, column=1, value=info_text)
        info_cell.font = Font(name='Calibri', size=11, bold=True, color='1A4731')
        info_cell.alignment = Alignment(vertical='center', wrap_text=True)
        ws_inv.merge_cells(start_row=2, start_column=1, end_row=2, end_column=len(ENCABEZADOS_INV))

        row_inv = 3
        n_inv = 1
        asesorias_grupo = sorted(ginfo['asesorias'], key=lambda a: (a.fecha_solicitud, a.id))

        for asesoria in asesorias_grupo:
            bloques = _bloques_con_datos(asesoria)
            total = len(bloques)
            if total == 0:
                continue

            for idx, ab in enumerate(bloques, 1):
                bloque = ab.bloque_horario
                fila = [
                    n_inv,
                    asesoria.id,
                    asesoria.fecha_solicitud.astimezone(tz_local).strftime('%Y-%m-%d %H:%M'),
                    asesoria.estado,
                    ginfo['nombre'],
                    ginfo['integrantes_str'],
                    asesoria.asignatura.nombre         if asesoria.asignatura else '',
                    asesoria.asignatura.area.nombre    if asesoria.asignatura and asesoria.asignatura.area else '',
                    bloque.fecha.strftime('%Y-%m-%d'),
                    bloque.hora_inicio.strftime('%H:%M'),
                    bloque.hora_fin.strftime('%H:%M'),
                    ab.temas_tratados or asesoria.temas_tratados or '',
                    ab.observaciones or asesoria.observaciones or '',
                    asesoria.compromisos or '',
                    _asistencia(ab.asistencia_estudiante_por_docente),
                    _asistencia(ab.asistencia_docente_por_docente),
                    _asistencia(ab.asistencia_docente_por_estudiante),
                    asesoria.comentario_calificacion or '',
                    idx,
                    total,
                    asesoria.cancelada_por or '',
                    timezone.localtime(asesoria.fecha_cancelacion).strftime('%Y-%m-%d %H:%M') if asesoria.fecha_cancelacion else '',
                    (asesoria.descripcion_cancelacion if asesoria.motivo_cancelacion == 'Otro' and asesoria.descripcion_cancelacion else asesoria.motivo_cancelacion or '') if asesoria.estado == 'Cancelada' else '',
                ]
                for col, val in enumerate(fila, 1):
                    cell = ws_inv.cell(row=row_inv, column=col, value=val)
                    cell.border = thin
                    cell.alignment = wrapped
                row_inv += 1
                n_inv += 1

    return wb

# Endpoint para obtener todos los periodos
@login_required
def get_periodos(request):
    """
    Retorna la lista de todos los periodos académicos.
    Los usuarios deben estar autenticados para acceder a esta información.
    """
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Usuario no autenticado'}, status=401)
    
    # Obtener todos los periodos ordenados por código (de más reciente a más antiguo)
    periodos = Periodo.objects.all().order_by('-codigo')
    
    # Serializar los datos
    periodos_data = [
        {
            'id': periodo.id,
            'codigo': periodo.codigo,
            'fecha_inicio': periodo.fecha_inicio.strftime('%Y-%m-%d'),
            'fecha_fin': periodo.fecha_fin.strftime('%Y-%m-%d'),
            'activo': periodo.activo
        }
        for periodo in periodos
    ]
    
    return JsonResponse(periodos_data, safe=False)

@login_required
def listar_docentes_por_periodo(request):
    """
    Proporciona una lista de docentes filtrados por periodo.
    Solo los directores pueden acceder a esta vista.
    Filtra los docentes según:
    1. El subtipo del director (Sistemas/Electrónica/etc.)
    2. Los docentes que están vinculados al periodo seleccionado
    """
    if not request.user.is_authenticated or request.user.rol != 'Director':
        return JsonResponse({'error': 'No autorizado. Solo directores pueden acceder a esta vista.'}, status=403)
    
    if not request.user.subtipo_director:
        return JsonResponse({'error': 'Error: El director no tiene un subtipo asignado.'}, status=400)
    
    # Obtener el parámetro de periodo
    periodo_codigo = request.GET.get('periodo')
    if not periodo_codigo:
        return JsonResponse({'error': 'Debe proporcionar un código de periodo.'}, status=400)
    
    try:
        # Obtener el periodo
        periodo = Periodo.objects.get(codigo=periodo_codigo)
    except Periodo.DoesNotExist:
        return JsonResponse({'error': f'No se encontró el periodo {periodo_codigo}.'}, status=404)
    
    try:
        # Mapeo de subtipo_director a subtipo_docente
        subtipo_docente_correspondiente = ""
        subtipo_director = request.user.subtipo_director
        
        if subtipo_director == "Director de Ing.Sistemas":
            subtipo_docente_correspondiente = "Docente de Ing.Sistemas"
        elif subtipo_director == "Director de Ing.Electrónica":
            subtipo_docente_correspondiente = "Docente de Ing.Electrónica"
        elif subtipo_director == "Director de Humanidades":
            subtipo_docente_correspondiente = "Docente de Humanidades"
        elif subtipo_director == "Director de Idiomas":
            subtipo_docente_correspondiente = "Docente de Idiomas"
        elif subtipo_director == "Director de Ciencias Básicas":
            subtipo_docente_correspondiente = "Docente de Ciencias Básicas"
        
        if not subtipo_docente_correspondiente:
            return JsonResponse({'error': 'No se pudo determinar el tipo de docentes a listar.'}, status=400)
        
        # Obtener todos los UsuarioPeriodo del periodo seleccionado
        # que correspondan a docentes del mismo subtipo del director
        usuarios_periodo = UsuarioPeriodo.objects.filter(
            periodo=periodo,
            rol='Docente',
            subtipo_docente=subtipo_docente_correspondiente,
            activo=True
        ).select_related('usuario').order_by('usuario__nombre_usuario')
        
        # Preparar datos para la respuesta
        docentes_data = [
            {
                'id': up.usuario.id,
                'nombre': up.usuario.nombre_usuario,
                'correo': up.usuario.correo,
                'subtipo': up.subtipo_docente
            }
            for up in usuarios_periodo
        ]
        
        return JsonResponse({
            'docentes': docentes_data,
            'periodo': periodo_codigo,
            'total': len(docentes_data)
        })
        
    except Exception as e:
        return JsonResponse({'error': f'Error al listar docentes: {str(e)}'}, status=500)

@login_required
def listar_docentes_para_reportes(request):
    """
    Proporciona una lista de docentes para los que un director puede generar reportes.
    Solo los directores pueden acceder a esta vista.
    Filtra los docentes según el subtipo del director (Sistemas/Electrónica).
    """
    if not request.user.is_authenticated or request.user.rol != 'Director':
        return JsonResponse({'error': 'No autorizado. Solo directores pueden acceder a esta vista.'}, status=403)
    
    if not request.user.subtipo_director:
        return JsonResponse({'error': 'Error: El director no tiene un subtipo asignado.'}, status=400)
    
    try:
        # Mapeo de subtipo_director a subtipo_docente
        subtipo_docente_correspondiente = ""
        subtipo_director = request.user.subtipo_director
        
        if subtipo_director == "Director de Ing.Sistemas":
            subtipo_docente_correspondiente = "Docente de Ing.Sistemas"
        elif subtipo_director == "Director de Ing.Electrónica":
            subtipo_docente_correspondiente = "Docente de Ing.Electrónica"
        elif subtipo_director == "Director de Humanidades":
            subtipo_docente_correspondiente = "Docente de Humanidades"
        elif subtipo_director == "Director de Idiomas":
            subtipo_docente_correspondiente = "Docente de Idiomas"
        elif subtipo_director == "Director de Ciencias Básicas":
            subtipo_docente_correspondiente = "Docente de Ciencias Básicas"
        
        if not subtipo_docente_correspondiente:
            return JsonResponse({'error': 'No se pudo determinar el tipo de docentes a listar.'}, status=400)
        
        # Filtrar docentes por el subtipo correspondiente
        docentes = Usuario.objects.filter(
            rol="Docente",
            subtipo_docente=subtipo_docente_correspondiente
        ).order_by('nombre_usuario')
        
        # Preparar datos para la respuesta
        docentes_data = [
            {
                'id': docente.id,
                'nombre': docente.nombre_usuario,
                'correo': docente.correo,
                'subtipo': docente.subtipo_docente
            }
            for docente in docentes
        ]
        
        return JsonResponse({'docentes': docentes_data})
        
    except Exception as e:
        return JsonResponse({'error': f'Error al listar docentes: {str(e)}'}, status=500)



# ─────────────────────────────────────────────────────────────────────────────
#  HELPER: Construye un documento Word de investigación para UN grupo
# ─────────────────────────────────────────────────────────────────────────────
def _construir_doc_investigacion(grupo, asesorias_grupo, docente, periodo_seleccionado,
                                 historico_info=None):
    """
    historico_info: dict opcional con {'nombre': str, 'participantes': list[dict]}
    cuando el grupo fue eliminado y grupo es None.
    """
    template_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        'templates', 'reportes', '3.docx'
    )
    doc = Document(template_path)

    # ── Determinar programa académico desde subtipo del docente ──────────────
    subtipo = docente.subtipo_docente or ""
    subtipo_lower = subtipo.lower()
    if "humanidades" in subtipo_lower:
        programa_academico = "Ingeniería de Sistemas - Humanidades"
    elif "idiomas" in subtipo_lower:
        programa_academico = "Ingeniería de Sistemas - Idiomas"
    elif "básicas" in subtipo_lower or "basicas" in subtipo_lower:
        programa_academico = "Ingeniería de Sistemas - Ciencias Básicas"
    elif "sistemas" in subtipo_lower:
        programa_academico = "Ingeniería de Sistemas"
    elif "electrónica" in subtipo_lower or "electronica" in subtipo_lower:
        programa_academico = "Ingeniería Electrónica"
    else:
        programa_academico = "Programa no especificado"

    # ── Estudiantes y título: desde grupo activo o desde histórico ───────────
    if historico_info:
        titulo_proyecto = historico_info['nombre'] + ' (eliminado)'
        participantes_hist = historico_info.get('participantes', [])
        # Simular lista de objetos con atributos nombre_usuario y semestre
        class _EstHist:
            def __init__(self, d):
                self.nombre_usuario = d.get('nombre_usuario', '')
                self.semestre = d.get('semestre', '')
        estudiantes = [_EstHist(p) for p in participantes_hist]
    else:
        estudiantes = list(grupo.estudiantes.all().order_by('id'))
        titulo_proyecto = grupo.nombre_proyecto or f"Grupo ID {grupo.id}"

    # ── Semestre: tomamos el del primer estudiante (si existe) ───────────────
    semestre_str = ""
    if estudiantes:
        sem = estudiantes[0].semestre
        semestre_str = str(sem) if sem else ""

    # ── Título del proyecto ──────────────────────────────────────────────────

    # ── Llenar tabla de encabezado (tabla 0) ─────────────────────────────────
    if len(doc.tables) >= 1:
        enc = doc.tables[0]
        try:
            enc.rows[0].cells[1].text = programa_academico
            enc.rows[0].cells[3].text = semestre_str
        except IndexError:
            pass
        try:
            enc.rows[1].cells[1].text = titulo_proyecto
        except IndexError:
            pass
        try:
            enc.rows[2].cells[1].text = docente.nombre_usuario
        except IndexError:
            pass

        # ── Cada estudiante en su propia fila: [3][1], [4][1], [5][1] ────────
        try:
            for idx, estudiante in enumerate(estudiantes):
                fila = enc.rows[3 + idx]
                fila.cells[1].text = estudiante.nombre_usuario
        except IndexError:
            pass

    # ── Llenar tabla de datos (tabla 1) ─────────────────────────────────────
    # ── Llenar tabla de datos (tabla 1) ─────────────────────────────────────
    if len(doc.tables) >= 2:
        tabla = doc.tables[1]
        contador = 1

        # ── Ordenar asesorías por fecha y hora de su primer bloque ───────────
        def get_primer_bloque_key(asesoria):
            primer = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha',
                'bloque_horario__hora_inicio'
            ).first()
            if primer:
                return (primer.bloque_horario.fecha, primer.bloque_horario.hora_inicio)
            return (date.max, time.max)

        asesorias_ordenadas = sorted(asesorias_grupo, key=get_primer_bloque_key)

        for asesoria in asesorias_ordenadas:
            bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha',
                'bloque_horario__hora_inicio'
            )

            if not bloques.exists():
                row = tabla.add_row()
                _set_cell(row.cells[0], str(contador))
                _set_cell(row.cells[1], "Sin fecha")
                _set_cell(row.cells[2], "Sin horario")
                _set_cell(row.cells[3], "Sin lugar")
                _set_cell(row.cells[4], asesoria.temas_tratados or "")
                _set_cell(row.cells[5], asesoria.observaciones or "")
                _set_cell(row.cells[6], asesoria.compromisos or "")
                _set_cell(row.cells[7], asesoria.comentario_calificacion or "")
                _set_cell(row.cells[8], asesoria.asistencia_estudiante or "Pendiente")
                contador += 1
                continue

            for asesoria_bloque in bloques:
                bloque = asesoria_bloque.bloque_horario
                row = tabla.add_row()

                _set_cell(row.cells[0], str(contador))
                _set_cell(row.cells[1], bloque.fecha.strftime('%d/%m/%Y'))

                horario_str = (
                    f"{bloque.hora_inicio.strftime('%H:%M')} - "
                    f"{bloque.hora_fin.strftime('%H:%M')}"
                )
                _set_cell(row.cells[2], horario_str)
                _set_cell(row.cells[3], bloque.lugar or "Sin especificar")

                temas = asesoria_bloque.temas_tratados or asesoria.temas_tratados or ""
                _set_cell(row.cells[4], temas)

                obs = asesoria_bloque.observaciones or asesoria.observaciones or ""
                _set_cell(row.cells[5], obs)

                _set_cell(row.cells[6], asesoria.compromisos or "")
                _set_cell(row.cells[7], asesoria.comentario_calificacion or "")

                asistencia_raw = asesoria_bloque.asistencia_estudiante_por_docente or "Pendiente"
                if asistencia_raw == 'Si asistió':
                    asistencia_str = "Asistió"
                elif asistencia_raw == 'No asistió':
                    asistencia_str = "No asistió"
                else:
                    asistencia_str = "Pendiente"
                _set_cell(row.cells[8], asistencia_str)

                contador += 1

    return doc


def _set_cell(cell, text, font_size=10):
    """Limpia la celda y escribe el texto con tamaño de fuente definido."""
    cell.text = text
    for para in cell.paragraphs:
        for run in para.runs:
            run.font.size = Pt(font_size)


def _construir_doc_normal(asesorias, docente, periodo_seleccionado):
    subtipo = docente.subtipo_docente or ""
    if subtipo == "Docente de Humanidades":
        programa_academico = "Ingeniería de sistemas - Humanidades"
    elif subtipo == "Docente de Idiomas":
        programa_academico = "Ingeniería de sistemas - Idiomas"
    elif subtipo == "Docente de Ciencias Básicas":
        programa_academico = "Ingeniería de sistemas - Ciencias Básicas"
    else:
        subtipo_lower = subtipo.lower()
        if "sistemas" in subtipo_lower:
            programa_academico = "Ingeniería de Sistemas"
        elif "electrónica" in subtipo_lower or "electronica" in subtipo_lower:
            programa_academico = "Ingeniería Electrónica"
        else:
            programa_academico = "Programa no especificado"

    template_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        'templates', 'reportes', '2.docx'
    )
    doc = Document(template_path)

    if len(doc.tables) >= 1:
        info_table = doc.tables[0]
        if len(info_table.rows) >= 1 and len(info_table.rows[0].cells) >= 6:
            info_table.rows[0].cells[1].text = docente.nombre_usuario
            info_table.rows[0].cells[3].text = programa_academico
            info_table.rows[0].cells[5].text = periodo_seleccionado

    if len(doc.tables) >= 2:
        table = doc.tables[1]
        contador_fila = 1

        # ── Ordenar asesorías por fecha y hora de su primer bloque ───────────
        def get_primer_bloque_key(asesoria):
            primer = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha',
                'bloque_horario__hora_inicio'
            ).first()
            if primer:
                return (primer.bloque_horario.fecha, primer.bloque_horario.hora_inicio)
            return (date.max, time.max)

        asesorias_ordenadas = sorted(asesorias, key=get_primer_bloque_key)

        for asesoria in asesorias_ordenadas:
            asesorias_bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha',
                'bloque_horario__hora_inicio'
            )

            if not asesorias_bloques.exists():
                row = table.add_row()
                row.cells[0].text = str(contador_fila)
                row.cells[1].text = asesoria.fecha_solicitud.strftime('%d/%m/%Y') if asesoria.fecha_solicitud else "N/A"
                row.cells[2].text = "N/A"
                row.cells[3].text = "N/A"
                row.cells[4].text = asesoria.estado
                row.cells[5].text = asesoria.estudiante.nombre_usuario if asesoria.estudiante else "N/A"
                semestre = asesoria.estudiante.semestre if asesoria.estudiante and asesoria.estudiante.semestre else "N/A"
                row.cells[6].text = str(semestre)
                row.cells[7].text = asesoria.temas_tratados or "No especificado"
                if len(row.cells) > 8:
                    row.cells[8].text = "Sin bloques"
                if len(row.cells) > 9:
                    row.cells[9].text = "Sin bloques"
                if len(row.cells) > 10:
                    row.cells[10].text = asesoria.comentario_calificacion or ""
                contador_fila += 1
                continue

            for asesoria_bloque in asesorias_bloques:
                bloque = asesoria_bloque.bloque_horario
                row = table.add_row()
                row.cells[0].text = str(contador_fila)
                row.cells[1].text = bloque.fecha.strftime('%d/%m/%Y')
                row.cells[2].text = bloque.hora_inicio.strftime('%H:%M')
                row.cells[3].text = bloque.hora_fin.strftime('%H:%M')
                row.cells[4].text = asesoria.estado
                row.cells[5].text = asesoria.estudiante.nombre_usuario if asesoria.estudiante else "N/A"
                semestre = asesoria.estudiante.semestre if asesoria.estudiante and asesoria.estudiante.semestre else "N/A"
                row.cells[6].text = str(semestre)
                temas = asesoria_bloque.temas_tratados or asesoria.temas_tratados or "No especificado"
                row.cells[7].text = temas

                if len(row.cells) > 8:
                    asistencia_estudiante = asesoria_bloque.asistencia_estudiante_por_docente
                    row.cells[8].text = (
                        "Asistió" if asistencia_estudiante == 'Si asistió'
                        else "No asistió" if asistencia_estudiante == 'No asistió'
                        else "Pendiente"
                    )
                if len(row.cells) > 9:
                    estado_final = asesoria_bloque.get_estado_asistencia_docente_final()
                    row.cells[9].text = (
                        "Asistió" if estado_final == 'Si asistió'
                        else "No asistió" if estado_final == 'No asistió'
                        else "En revisión" if estado_final == 'En revisión'
                        else "Pendiente"
                    )
                if len(row.cells) > 10:
                    row.cells[10].text = asesoria.comentario_calificacion or ""

                contador_fila += 1

    return doc


@login_required
def generar_reporte_asesoria_propio(request):
    if not request.user.is_authenticated or request.user.rol != 'Docente':
        return HttpResponse("No autorizado. Solo docentes pueden generar sus propios reportes.", status=403)

    docente = request.user

    # ── Período ──────────────────────────────────────────────────────────────
    periodo_seleccionado = request.GET.get('periodo')
    periodo_obj = None

    if not periodo_seleccionado:
        periodo_obj = Periodo.objects.filter(activo=True).first()
        if periodo_obj:
            periodo_seleccionado = periodo_obj.codigo
        else:
            periodo_seleccionado = timezone.now().strftime("%Y-%d")
    else:
        try:
            periodo_obj = Periodo.objects.get(codigo=periodo_seleccionado)
        except Periodo.DoesNotExist:
            return HttpResponse(f"Período '{periodo_seleccionado}' no encontrado", status=400)

    # ── Filtros comunes ───────────────────────────────────────────────────────
    fecha_inicio  = request.GET.get('fecha_inicio')
    fecha_fin     = request.GET.get('fecha_fin')
    estado_filtro = request.GET.get('estado')
    asignatura_id = request.GET.get('asignatura_id')

    # ── Consulta base — incluye todos los estados para normales ─────────────
    asesorias_base = Asesoria.objects.filter(docente=docente)

    if fecha_inicio:
        try:
            fecha_inicio_obj = datetime.strptime(fecha_inicio, '%Y-%m-%d').date()
            ids_ok = Asesoria.objects.filter(
                bloques_asesoria__bloque_horario__fecha__gte=fecha_inicio_obj
            ).values_list('id', flat=True)
            asesorias_base = asesorias_base.filter(id__in=ids_ok)
        except ValueError:
            return HttpResponse("Formato de fecha_inicio inválido. Use YYYY-MM-DD", status=400)

    if fecha_fin:
        try:
            fecha_fin_obj = datetime.strptime(fecha_fin, '%Y-%m-%d').date()
            ids_ok = Asesoria.objects.filter(
                bloques_asesoria__bloque_horario__fecha__lte=fecha_fin_obj
            ).values_list('id', flat=True)
            asesorias_base = asesorias_base.filter(id__in=ids_ok)
        except ValueError:
            return HttpResponse("Formato de fecha_fin inválido. Use YYYY-MM-DD", status=400)

    if estado_filtro:
        mapa = {
            'asistio':    'Si asistió',
            'no_asistio': 'No asistió',
            'pendiente':  'Pendiente',
        }
        if estado_filtro in mapa:
            ids_ok = Asesoria.objects.filter(
                bloques_asesoria__asistencia_estudiante_por_docente=mapa[estado_filtro]
            ).values_list('id', flat=True)
            asesorias_base = asesorias_base.filter(id__in=ids_ok)

    if asignatura_id:
        try:
            asesorias_base = asesorias_base.filter(asignatura_id=int(asignatura_id))
        except ValueError:
            return HttpResponse("ID de asignatura inválido", status=400)

    # Filtro por estado de la asesoría (para normales; investigación siempre Finalizada)
    estado_asesoria_filtro = request.GET.get('estado_asesoria')
    ESTADOS_WORD = ['Aprobada', 'En curso', 'Finalizada', 'Cancelada']
    if estado_asesoria_filtro and estado_asesoria_filtro in ESTADOS_WORD:
        asesorias_base = asesorias_base.filter(estado=estado_asesoria_filtro)

    # ── Ordenar por fecha_solicitud e id para evitar duplicados con distinct()
    asesorias_base = asesorias_base.distinct().order_by('fecha_solicitud', 'id')

    # ── Separar: normales vs investigación ───────────────────────────────────
    # Normales: todos los estados; investigación: solo Finalizada
    asesorias_normales      = asesorias_base.exclude(asignatura__area__nombre__icontains='investigac')
    # Incluir tanto grupos activos como grupos eliminados (históricos)
    asesorias_investigacion = asesorias_base.filter(
        asignatura__area__nombre__icontains='investigac',
        estado='Finalizada',
    ).filter(
        Q(grupo_investigacion__isnull=False) |
        Q(nombre_grupo_historico__isnull=False)
    ).exclude(nombre_grupo_historico='')

    tiene_normales      = asesorias_normales.exists()
    tiene_investigacion = asesorias_investigacion.exists()

    if not tiene_normales and not tiene_investigacion:
        return HttpResponse("No se encontraron asesorías con los filtros seleccionados.", status=404)

    fecha_ts = datetime.now().strftime("%Y%m%d_%H%M%S")

    # ════════════════════════════════════════════════════════════════════════
    #  CASO 1: Solo asesorías normales
    # ════════════════════════════════════════════════════════════════════════
    if tiene_normales and not tiene_investigacion:
        doc = _construir_doc_normal(asesorias_normales, docente, periodo_seleccionado)
        output = io.BytesIO()
        doc.save(output)
        output.seek(0)

        nombre = (
            f"Reporte_Asesorias_{docente.nombre_usuario.replace(' ', '_')}"
            f"_{fecha_ts}.docx"
        )
        response = HttpResponse(
            output.read(),
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
        response['Content-Disposition'] = f'attachment; filename="{nombre}"'
        return response

    # ── Helper: itera grupos activos e históricos devolviendo (nombre_seguro, doc) ──
    def _generar_docs_investigacion(asesorias_inv):
        docs = []
        vistos = set()

        # Grupos activos
        grupos_ids = asesorias_inv.filter(
            grupo_investigacion__isnull=False
        ).values_list('grupo_investigacion', flat=True).distinct()
        for grupo in GrupoInvestigacion.objects.filter(id__in=grupos_ids):
            asesorias_grupo = asesorias_inv.filter(grupo_investigacion=grupo)
            doc = _construir_doc_investigacion(grupo, asesorias_grupo, docente, periodo_seleccionado)
            nombre_seg = _nombre_archivo_seguro(grupo.nombre_proyecto or f"Grupo_{grupo.id}")
            docs.append((nombre_seg, doc))
            vistos.add(grupo.id)

        # Grupos históricos (eliminados)
        for asesoria in asesorias_inv.filter(
            grupo_investigacion__isnull=True,
            nombre_grupo_historico__isnull=False,
        ).exclude(nombre_grupo_historico='').order_by('nombre_grupo_historico', 'id'):
            clave = asesoria.nombre_grupo_historico
            if clave in vistos:
                continue
            vistos.add(clave)
            asesorias_grupo = asesorias_inv.filter(nombre_grupo_historico=clave)
            historico_info = {
                'nombre': clave,
                'participantes': asesoria.participantes_historicos or [],
            }
            doc = _construir_doc_investigacion(
                None, asesorias_grupo, docente, periodo_seleccionado,
                historico_info=historico_info,
            )
            nombre_seg = _nombre_archivo_seguro(clave)
            docs.append((nombre_seg, doc))

        return docs

    # ════════════════════════════════════════════════════════════════════════
    #  CASO 2: Solo investigación
    # ════════════════════════════════════════════════════════════════════════
    if not tiene_normales and tiene_investigacion:
        docs_inv = _generar_docs_investigacion(asesorias_investigacion)

        if len(docs_inv) == 1:
            nombre_seg, doc = docs_inv[0]
            output = io.BytesIO()
            doc.save(output)
            output.seek(0)
            nombre = f"Reporte_Investigacion_{nombre_seg}_{fecha_ts}.docx"
            response = HttpResponse(
                output.read(),
                content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            )
            response['Content-Disposition'] = f'attachment; filename="{nombre}"'
            return response

        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
            for nombre_seg, doc in docs_inv:
                buf = io.BytesIO()
                doc.save(buf)
                buf.seek(0)
                zf.writestr(f"Reporte_Investigacion_{nombre_seg}.docx", buf.read())

        zip_buffer.seek(0)
        nombre_zip = f"Reportes_Investigacion_{docente.nombre_usuario.replace(' ', '_')}_{fecha_ts}.zip"
        response = HttpResponse(zip_buffer.read(), content_type='application/zip')
        response['Content-Disposition'] = f'attachment; filename="{nombre_zip}"'
        return response

    # ════════════════════════════════════════════════════════════════════════
    #  CASO 3: Ambos tipos
    # ════════════════════════════════════════════════════════════════════════
    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:

        doc_normal = _construir_doc_normal(asesorias_normales, docente, periodo_seleccionado)
        buf_normal = io.BytesIO()
        doc_normal.save(buf_normal)
        buf_normal.seek(0)
        zf.writestr(
            f"Reporte_Asesorias_Normal_{docente.nombre_usuario.replace(' ', '_')}.docx",
            buf_normal.read()
        )

        for nombre_seg, doc_inv in _generar_docs_investigacion(asesorias_investigacion):
            buf_inv = io.BytesIO()
            doc_inv.save(buf_inv)
            buf_inv.seek(0)
            zf.writestr(f"Reporte_Investigacion_{nombre_seg}.docx", buf_inv.read())

    zip_buffer.seek(0)
    nombre_zip = (
        f"Reportes_Asesorias_{docente.nombre_usuario.replace(' ', '_')}"
        f"_{fecha_ts}.zip"
    )
    response = HttpResponse(zip_buffer.read(), content_type='application/zip')
    response['Content-Disposition'] = f'attachment; filename="{nombre_zip}"'
    return response

def obtener_periodo_activo():
    """Obtiene el periodo académico activo actual"""
    return Periodo.objects.filter(activo=True).first()

def validar_periodo_activo():
    """
    Valida que exista un periodo activo.
    Retorna (periodo, None) si existe, o (None, JsonResponse) si no existe.
    """
    periodo = obtener_periodo_activo()
    if not periodo:
        return None, JsonResponse({
            "mensaje": "No hay periodo activo disponible. Por favor, contacte al Administrador."
        }, status=400)
    return periodo, None

@csrf_exempt
def crear_horario_adicional(request):
    if request.method == "POST":
        try:
            if not request.user.is_authenticated:
                return JsonResponse({"mensaje": "No autorizado"}, status=401)

            if request.user.rol != "Docente":
                return JsonResponse({"mensaje": "Solo los docentes pueden crear horarios adicionales"}, status=403)

            data = json.loads(request.body)
            fecha_str = data.get("fecha")
            hora_inicio_str = data.get("hora_inicio")
            hora_fin_str = data.get("hora_fin")
            lugar = data.get("lugar")
            motivo = data.get("motivo", "")

            if not lugar:
                return JsonResponse({"mensaje": "El lugar de encuentro es obligatorio"}, status=400)

            try:
                fecha = datetime.strptime(fecha_str, "%Y-%m-%d").date()
            except ValueError:
                return JsonResponse({"mensaje": "Formato de fecha inválido. Use YYYY-MM-DD."}, status=400)

            # ── Validar festivo ANTES de cualquier otra comprobación de fecha ──
            festivos = obtener_festivos_colombia(fecha.year)
            if es_festivo(fecha, festivos):
                return JsonResponse({
                    "mensaje": f"La fecha {fecha.strftime('%d/%m/%Y')} es un día festivo en Colombia. No se pueden crear horarios en días festivos."
                }, status=400)

            weekday_map = {
                0: 'Lunes', 1: 'Martes', 2: 'Miércoles',
                3: 'Jueves', 4: 'Viernes', 5: 'Sábado', 6: 'Domingo'
            }
            dia_semana_python = fecha.weekday()
            dia = weekday_map[dia_semana_python]

            if dia_semana_python >= 5:
                return JsonResponse({"mensaje": "Solo se pueden crear horarios de lunes a viernes."}, status=400)

            hora_inicio = datetime.strptime(hora_inicio_str, "%H:%M").time()
            hora_fin = datetime.strptime(hora_fin_str, "%H:%M").time()

            hora_min = time(7, 0)
            hora_max = time(20, 0)

            if hora_inicio < hora_min or hora_inicio > hora_max:
                return JsonResponse({"mensaje": "La hora de inicio debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_fin < hora_min or hora_fin > hora_max:
                return JsonResponse({"mensaje": "La hora de fin debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_inicio >= hora_fin:
                return JsonResponse({"mensaje": "La hora de inicio debe ser anterior a la hora de fin"}, status=400)

            inicio_minutos = hora_inicio.hour * 60 + hora_inicio.minute
            fin_minutos = hora_fin.hour * 60 + hora_fin.minute
            diferencia_minutos = fin_minutos - inicio_minutos

            if diferencia_minutos < 15:
                return JsonResponse({"mensaje": "La duración mínima debe ser de 15 minutos"}, status=400)

            if diferencia_minutos % 15 != 0:
                return JsonResponse({"mensaje": "La duración debe ser múltiplo de 15 minutos"}, status=400)

            periodo_obj = Periodo.objects.filter(
                fecha_fin__gte=timezone.now().date(), activo=True
            ).order_by('fecha_inicio').first()
            if not periodo_obj:
                return JsonResponse({"mensaje": "No hay periodo vigente"}, status=400)

            if fecha < periodo_obj.fecha_inicio or fecha > periodo_obj.fecha_fin:
                return JsonResponse({
                    "mensaje": f"La fecha debe estar dentro del periodo {periodo_obj.codigo}"
                }, status=400)

            import pytz
            from datetime import datetime as dt
            tz_bogota = pytz.timezone('America/Bogota')
            ahora_bogota = dt.now(tz_bogota)
            fecha_hoy_bogota = ahora_bogota.date()
            hora_actual_bogota = ahora_bogota.time().replace(tzinfo=None)

            if fecha < fecha_hoy_bogota:
                return JsonResponse({"mensaje": "No se puede crear un horario adicional en una fecha que ya pasó"}, status=400)

            if fecha == fecha_hoy_bogota:
                if hora_inicio < hora_actual_bogota:
                    return JsonResponse({"mensaje": "No se puede crear un horario adicional con una hora de inicio que ya pasó"}, status=400)

            horarios_regulares_solapados = Horario.objects.filter(
                docente=request.user,
                periodo=periodo_obj,
                fecha=fecha
            ).filter(hora_inicio__lt=hora_fin, hora_fin__gt=hora_inicio)

            if horarios_regulares_solapados.exists():
                horario_conflicto = horarios_regulares_solapados.first()
                return JsonResponse({
                    "mensaje": f"Ya existe un horario regular en esa fecha y hora (de {horario_conflicto.hora_inicio.strftime('%H:%M')} a {horario_conflicto.hora_fin.strftime('%H:%M')})"
                }, status=400)

            horarios_adicionales_solapados = HorarioAdicional.objects.filter(
                docente=request.user,
                periodo=periodo_obj,
                fecha=fecha,
                activo=True
            ).filter(hora_inicio__lt=hora_fin, hora_fin__gt=hora_inicio)

            if horarios_adicionales_solapados.exists():
                horario_conflicto = horarios_adicionales_solapados.first()
                return JsonResponse({
                    "mensaje": f"Ya existe un horario adicional en esa fecha y hora (de {horario_conflicto.hora_inicio.strftime('%H:%M')} a {horario_conflicto.hora_fin.strftime('%H:%M')})"
                }, status=400)

            horario_adicional = HorarioAdicional.objects.create(
                docente=request.user,
                periodo=periodo_obj,
                dia=dia,
                fecha=fecha,
                hora_inicio=hora_inicio,
                hora_fin=hora_fin,
                motivo=motivo,
                activo=True
            )

            current_time = datetime.combine(fecha, hora_inicio)
            end_time = datetime.combine(fecha, hora_fin)
            while current_time < end_time:
                BloqueHorario.objects.create(
                    horario_adicional=horario_adicional,
                    fecha=fecha,
                    hora_inicio=current_time.time(),
                    hora_fin=(current_time + timedelta(minutes=15)).time(),
                    lugar=lugar
                )
                current_time += timedelta(minutes=15)

            return JsonResponse({
                "mensaje": "Horario adicional creado con éxito",
                "horario_id": horario_adicional.id
            }, status=201)

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def obtener_horarios_adicionales(request):
    if request.method == "GET":
        try:
            if not request.user.is_authenticated:
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            # Obtener el periodo vigente
            periodo_vigente = Periodo.objects.filter(activo=True).first()
            
            if not periodo_vigente:
                return JsonResponse({"mensaje": "No hay un periodo vigente configurado"}, status=400)
            
            # Obtener la fecha y hora actual
            ahora = timezone.localtime(timezone.now())
            fecha_actual = ahora.date()
            hora_actual = ahora.time()
            
            # Obtener TODOS los bloques de horarios adicionales del docente
            bloques_adicionales = BloqueHorario.objects.filter(
                horario_adicional__docente=request.user,
                horario_adicional__periodo=periodo_vigente,
                horario_adicional__activo=True,
                horario_adicional__isnull=False  # Solo bloques de horarios adicionales
            ).select_related('horario_adicional')
            
            bloques_data = []
            
            for bloque in bloques_adicionales:
                bloque_fecha = bloque.fecha
                bloque_hora_fin = bloque.hora_fin
                
                # Filtrar solo bloques FUTUROS
                if bloque_fecha > fecha_actual or (bloque_fecha == fecha_actual and bloque_hora_fin > hora_actual):
                    bloques_data.append({
                        "horario_id": bloque.horario_adicional.id,
                        "bloque_id": bloque.id,
                        "dia": bloque.horario_adicional.dia,
                        "fecha": bloque.fecha.strftime("%Y-%m-%d"),
                        "hora_inicio": bloque.hora_inicio.strftime("%H:%M"),
                        "hora_fin": bloque.hora_fin.strftime("%H:%M"),
                        "lugar": bloque.lugar,
                        "motivo": bloque.horario_adicional.motivo,
                        "periodo_codigo": periodo_vigente.codigo,
                        "fecha_creacion": bloque.horario_adicional.fecha_creacion.strftime("%Y-%m-%d %H:%M:%S")
                    })
            
            return JsonResponse({
                "horarios_adicionales": bloques_data,
                "periodo_actual": {
                    "codigo": periodo_vigente.codigo,
                    "fecha_inicio": periodo_vigente.fecha_inicio.strftime("%Y-%m-%d"),
                    "fecha_fin": periodo_vigente.fecha_fin.strftime("%Y-%m-%d")
                }
            }, status=200)
        
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def editar_horario_adicional(request):
    if request.method == "PUT":
        try:
            if not request.user.is_authenticated or request.user.rol != "Docente":
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            dia = data.get("dia")
            fecha_str = data.get("fecha")
            hora_inicio_str = data.get("hora_inicio")
            hora_fin_str = data.get("hora_fin")
            lugar = data.get("lugar")
            motivo = data.get("motivo", "")
            
            if not lugar:
                return JsonResponse({"mensaje": "El lugar de encuentro es obligatorio"}, status=400)
            
            try:
                horario_ad = HorarioAdicional.objects.get(id=horario_id, docente=request.user)
            except HorarioAdicional.DoesNotExist:
                return JsonResponse({"mensaje": "Horario adicional no encontrado"}, status=404)
            
            if Asesoria.objects.filter(bloques_horario__horario_adicional=horario_ad).exists():
                return JsonResponse({
                    "mensaje": "No se puede editar el horario porque tiene asesorías registradas. Puedes crear un nuevo horario."
                }, status=400)

            dias_validos = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]
            if dia not in dias_validos:
                return JsonResponse({"mensaje": "Día no válido. Debe ser de lunes a viernes."}, status=400)
            
            try:
                fecha = datetime.strptime(fecha_str, "%Y-%m-%d").date()
            except ValueError:
                return JsonResponse({"mensaje": "Formato de fecha inválido. Use YYYY-MM-DD."}, status=400)

            # ── Validación: festivo ───────────────────────────────────────
            festivos = obtener_festivos_colombia(fecha.year)
            if es_festivo(fecha, festivos):
                return JsonResponse({
                    "mensaje": f"La fecha {fecha.strftime('%d/%m/%Y')} es un día festivo en Colombia. No se pueden registrar horarios en días festivos."
                }, status=400)
            # ─────────────────────────────────────────────────────────────
            
            weekday_map = {
                0: 'Lunes',
                1: 'Martes',
                2: 'Miércoles',
                3: 'Jueves',
                4: 'Viernes',
                5: 'Sábado',
                6: 'Domingo'
            }
            dia_semana_python = fecha.weekday()
            dia_esperado = weekday_map[dia_semana_python]
            if dia != dia_esperado:
                return JsonResponse({
                    "mensaje": f"El día seleccionado ({dia}) no coincide con el día de la fecha seleccionada ({dia_esperado})"
                }, status=400)
            
            hora_inicio = datetime.strptime(hora_inicio_str, "%H:%M").time()
            hora_fin = datetime.strptime(hora_fin_str, "%H:%M").time()
            
            hora_min = time(7, 0)
            hora_max = time(20, 0)
            
            if hora_inicio < hora_min or hora_inicio > hora_max:
                return JsonResponse({"mensaje": "La hora de inicio debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_fin < hora_min or hora_fin > hora_max:
                return JsonResponse({"mensaje": "La hora de fin debe estar entre 7:00 AM y 8:00 PM"}, status=400)
            if hora_inicio >= hora_fin:
                return JsonResponse({"mensaje": "La hora de inicio debe ser anterior a la hora de fin"}, status=400)

            hoy = timezone.localdate()
            ahora = timezone.localtime().time()

            if fecha == hoy:
                if hora_inicio <= ahora:
                    return JsonResponse(
                        {"mensaje": "No puedes editar el horario con una hora de inicio que ya pasó en el día de hoy."},
                        status=400
                    )

            inicio_minutos = hora_inicio.hour * 60 + hora_inicio.minute
            fin_minutos = hora_fin.hour * 60 + hora_fin.minute
            diferencia_minutos = fin_minutos - inicio_minutos
            
            if diferencia_minutos < 15:
                return JsonResponse({"mensaje": "La duración mínima debe ser de 15 minutos"}, status=400)
            
            if diferencia_minutos % 15 != 0:
                return JsonResponse({"mensaje": "La duración debe ser múltiplo de 15 minutos"}, status=400)
            
            if fecha < horario_ad.periodo.fecha_inicio or fecha > horario_ad.periodo.fecha_fin:
                return JsonResponse({"mensaje": f"La fecha debe estar dentro del periodo {horario_ad.periodo.codigo}"}, status=400)
            
            horario_existente = HorarioAdicional.objects.filter(
                docente=request.user,
                periodo=horario_ad.periodo,
                fecha=fecha,
                hora_inicio=hora_inicio,
                hora_fin=hora_fin
            ).exclude(id=horario_id).exists()
            
            if horario_existente:
                return JsonResponse({"mensaje": "Ya existe otro horario adicional para esa fecha y horario"}, status=400)

            horario_ad.dia = dia
            horario_ad.fecha = fecha
            horario_ad.hora_inicio = hora_inicio
            horario_ad.hora_fin = hora_fin
            horario_ad.motivo = motivo
            horario_ad.save()
            
            bloques_necesarios = []
            current_time = datetime.combine(fecha, hora_inicio)
            end_time = datetime.combine(fecha, hora_fin)
            while current_time < end_time:
                bloques_necesarios.append((
                    fecha,
                    current_time.time(),
                    (current_time + timedelta(minutes=15)).time()
                ))
                current_time += timedelta(minutes=15)

            bloques_existentes = BloqueHorario.objects.filter(horario_adicional=horario_ad)
            for bloque in bloques_existentes:
                clave = (bloque.fecha, bloque.hora_inicio, bloque.hora_fin)
                if clave not in bloques_necesarios:
                    tiene_asesorias = bloque.asesorias_relacionadas.filter(
                        estado__in=['Aprobada', 'En curso']
                    ).exists()
                    if not tiene_asesorias:
                        bloque.delete()

            for fecha_b, hi, hf in bloques_necesarios:
                bloque_existente = BloqueHorario.objects.filter(
                    horario_adicional=horario_ad,
                    fecha=fecha_b,
                    hora_inicio=hi,
                    hora_fin=hf
                ).first()
                if bloque_existente:
                    if bloque_existente.lugar != lugar:
                        bloque_existente.lugar = lugar
                        bloque_existente.save()
                else:
                    BloqueHorario.objects.create(
                        horario_adicional=horario_ad,
                        fecha=fecha_b,
                        hora_inicio=hi,
                        hora_fin=hf,
                        lugar=lugar
                    )
            
            return JsonResponse({"mensaje": "Horario adicional actualizado con éxito"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


@csrf_exempt
def eliminar_horario_adicional(request):
    if request.method == "DELETE":
        try:
            if not request.user.is_authenticated or request.user.rol != "Docente":
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            
            # Verificar que el horario adicional pertenezca al docente
            try:
                horario_ad = HorarioAdicional.objects.get(id=horario_id, docente=request.user)
            except HorarioAdicional.DoesNotExist:
                return JsonResponse({"mensaje": "Horario adicional no encontrado"}, status=404)
            
            # Bloquear eliminación si existe cualquier asesoría asociada, sin importar el estado
            if Asesoria.objects.filter(bloques_horario__horario_adicional=horario_ad).exists():
                return JsonResponse({
                    "mensaje": "No se puede eliminar el horario porque tiene asesorías registradas."
                }, status=400)
            
            # Eliminar horario adicional (la eliminación en cascada se encargará de los bloques)
            horario_ad.delete()
            
            return JsonResponse({"mensaje": "Horario adicional eliminado con éxito"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def activar_desactivar_horario_adicional(request):
    """Función para activar o desactivar un horario adicional"""
    if request.method == "PUT":
        try:
            if not request.user.is_authenticated or request.user.rol != "Docente":
                return JsonResponse({"mensaje": "No autorizado"}, status=401)
            
            data = json.loads(request.body)
            horario_id = data.get("horario_id")
            activo = data.get("activo", True)
            
            # Verificar que el horario adicional pertenezca al docente
            try:
                horario_ad = HorarioAdicional.objects.get(id=horario_id, docente=request.user)
            except HorarioAdicional.DoesNotExist:
                return JsonResponse({"mensaje": "Horario adicional no encontrado"}, status=404)
            
            # Si se va a desactivar, verificar que no tenga asesorías activas
            if not activo:
                asesorias_activas = Asesoria.objects.filter(
                    bloques_horario__horario_adicional=horario_ad
                ).exclude(estado__in=['Cancelada', 'Finalizada']).exists()
                
                if asesorias_activas:
                    return JsonResponse({
                        "mensaje": "No se puede desactivar el horario adicional porque tiene asesorías activas"
                    }, status=400)
            
            horario_ad.activo = activo
            horario_ad.save()
            
            estado_texto = "activado" if activo else "desactivado"
            return JsonResponse({"mensaje": f"Horario adicional {estado_texto} con éxito"}, status=200)
            
        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)
    
    return JsonResponse({"mensaje": "Método no permitido"}, status=405)


def validar_formato_email(email):
    """
    Valida el formato básico de un email usando el validador de Django y regex
    """
    try:
        # Usar el validador de Django primero (más robusto)
        validate_email(email)
        
        # Validación adicional con regex personalizada
        pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        return re.match(pattern, email) is not None
        
    except ValidationError:
        return False

def verificar_conexion_internet():
    """
    Verifica si hay conexión a internet intentando resolver DNS de Google
    """
    try:
        dns.resolver.resolve('google.com', 'A')
        return True
    except (dns.resolver.NXDOMAIN, dns.resolver.Timeout, Exception):
        return False

def verificar_dominio_mx(dominio):
    """
    Verifica si el dominio tiene registros MX configurados
    """
    try:
        # Verificar conexión a internet primero
        if not verificar_conexion_internet():
            return False, "Sin conexión a internet"
            
        mx_records = dns.resolver.resolve(dominio, 'MX')
        return len(mx_records) > 0, "Dominio válido"
        
    except dns.resolver.NXDOMAIN:
        return False, "El dominio no existe"
    except dns.resolver.NoAnswer:
        return False, "El dominio no tiene registros MX configurados"
    except dns.resolver.Timeout:
        return False, "Tiempo de espera agotado al verificar el dominio"
    except Exception as e:
        return False, f"Error al verificar el dominio: {str(e)}"

def verificar_correo_smtp(email):
    """
    Verifica si un correo electrónico puede recibir emails
    conectándose al servidor SMTP del dominio
    """
    try:
        # Extraer el dominio del email
        dominio = email.split('@')[1]
        
        # Primero verificar si el dominio tiene registros MX
        dominio_valido, mensaje_dominio = verificar_dominio_mx(dominio)
        if not dominio_valido:
            return False, mensaje_dominio
            
        # Obtener el servidor MX
        mx_records = dns.resolver.resolve(dominio, 'MX')
        mx_record = str(mx_records[0].exchange)
        
        # Intentar conectar al servidor SMTP con timeout más corto
        server = smtplib.SMTP(timeout=15)
        
        try:
            server.connect(mx_record, 25)
            server.helo('verification.com')
            server.mail('noreply@verification.com')
            
            # Verificar si el correo existe
            code, message = server.rcpt(email)
            
            # Códigos que indican que el correo es válido o posiblemente válido
            if code in [250, 251]:
                return True, "Correo válido y puede recibir emails"
            elif code == 252:
                return True, "Correo válido (verificación parcial)"
            else:
                return False, f"El correo no existe en el servidor (código: {code})"
                
        finally:
            try:
                server.quit()
            except:
                pass
            
    except smtplib.SMTPServerDisconnected:
        return False, "No se pudo conectar al servidor de correo del dominio"
    except smtplib.SMTPRecipientsRefused:
        return False, "El servidor de correo rechazó la dirección"
    except smtplib.SMTPConnectError:
        return False, "Error de conexión con el servidor de correo"
    except socket.timeout:
        return False, "Tiempo de espera agotado al verificar el correo"
    except socket.gaierror:
        return False, "No se pudo resolver la dirección del servidor de correo"
    except dns.resolver.Timeout:
        return False, "Sin conexión a internet o tiempo de espera agotado"
    except Exception as e:
        # Log del error para debugging
        print(f"Error en verificación SMTP: {str(e)}")
        return False, f"Error de conexión: verifique su conexión a internet"

def validar_correo_completo(email):
    """
    Valida el formato del correo y que pertenezca a dominios permitidos.
    Evita verificaciones SMTP que pueden fallar por timeout.
    """
    try:
        # Validar que no esté vacío
        if not email or not email.strip():
            return False, "El correo electrónico no puede estar vacío"
        
        email = email.strip().lower()

        # Validar formato básico
        if not validar_formato_email(email):
            return False, "El formato del correo electrónico no es válido"

        # Extraer dominio
        dominio = email.split('@')[-1]

        # Solo permitir dominios institucionales o Gmail
        dominios_permitidos = ["unicesmag.edu.co", "gmail.com"]

        if dominio not in dominios_permitidos:
            return False, f"Solo se permiten correos institucionales (@unicesmag.edu.co) o Gmail (@gmail.com)."

        return True, "Correo válido y dominio permitido"
    
    except Exception as e:
        return False, f"Error en la validación del correo: {str(e)}"


def validar_correo_modo_offline(email):
    """
    Validación básica para usar cuando no hay conexión a internet
    """
    try:
        if not email or not email.strip():
            return False, "El correo electrónico no puede estar vacío"
        
        email = email.strip().lower()
        
        if not validar_formato_email(email):
            return False, "El formato del correo electrónico no es válido"
        
        # Lista de dominios comunes que sabemos que existen
        dominios_confiables = [
            'gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com',
            'icloud.com', 'live.com', 'msn.com', 'hotmail.es',
            'gmail.es', 'yahoo.es', 'outlook.es'
        ]
        
        dominio = email.split('@')[1]
        if dominio in dominios_confiables:
            return True, "Formato válido (verificación offline)"
        else:
            return True, "Formato válido - no se pudo verificar la existencia del dominio"
            
    except Exception as e:
        return False, f"Error en validación offline: {str(e)}"
     

@csrf_exempt
def cancelar_bloque_docente(request):
    """
    Permite al docente cancelar un rango de tiempo de su horario para un día específico.

    Flujo:
    1. Valida el rango y que existan bloques del docente en ese rango/fecha.
    2. Verifica que no haya una cancelación solapada ya registrada.
    3. Cancela todas las asesorías (Aprobada / En curso) dentro del rango.
    4. Notifica por correo a cada estudiante afectado.
    5. Crea el registro CancelacionBloque que bloquea esos slots para el futuro.

    Método: POST
    Rol requerido: Docente
    """
    if request.method != "POST":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)

    if not request.user.is_authenticated or request.user.rol != "Docente":
        return JsonResponse({"mensaje": "No autorizado"}, status=403)

    try:
        data = json.loads(request.body)

        fecha_str    = data.get("fecha")
        hora_ini_str = data.get("hora_inicio")
        hora_fin_str = data.get("hora_fin")
        motivo       = data.get("motivo", "Otro")
        descripcion  = data.get("descripcion", "")

        # ── Validaciones básicas ─────────────────────────────────────────────
        if not all([fecha_str, hora_ini_str, hora_fin_str]):
            return JsonResponse(
                {"mensaje": "fecha, hora_inicio y hora_fin son obligatorios"},
                status=400,
            )

        motivos_validos = [m[0] for m in CancelacionBloque.MOTIVOS_PREDEFINIDOS]
        if motivo not in motivos_validos:
            return JsonResponse(
                {"mensaje": f"Motivo inválido. Opciones: {', '.join(motivos_validos)}"},
                status=400,
            )

        try:
            fecha     = datetime.strptime(fecha_str,    "%Y-%m-%d").date()
            hora_ini  = datetime.strptime(hora_ini_str, "%H:%M").time()
            hora_fin_ = datetime.strptime(hora_fin_str, "%H:%M").time()
        except ValueError:
            return JsonResponse(
                {"mensaje": "Formato inválido. Usa YYYY-MM-DD para fechas y HH:MM para horas"},
                status=400,
            )

        # ── Validación de rango horario permitido (07:00 – 20:00) ───────────
        HORA_MIN = time(7, 0)
        HORA_MAX = time(20, 0)

        if hora_ini < HORA_MIN or hora_fin_ > HORA_MAX:
            return JsonResponse(
                {"mensaje": "El rango horario debe estar entre las 07:00 y las 20:00."},
                status=400,
            )

        # ── Validación de múltiplos de 15 minutos ───────────────────────────
        if hora_ini.minute % 15 != 0 or hora_fin_.minute % 15 != 0:
            return JsonResponse(
                {"mensaje": "Las horas deben estar en intervalos de 15 minutos (00, 15, 30 ó 45)."},
                status=400,
            )

        if hora_ini >= hora_fin_:
            return JsonResponse(
                {"mensaje": "La hora de inicio debe ser anterior a la hora de fin"},
                status=400,
            )

        # La fecha no puede ser en el pasado
        if fecha < timezone.now().date():
            return JsonResponse(
                {"mensaje": "No se puede cancelar un bloque en una fecha pasada"},
                status=400,
            )

        # ── Validación de hora solo si la fecha es hoy (usando zona horaria consistente) ──
        hoy_local = timezone.localtime(timezone.now()).date()
        fecha_compare = fecha

        if fecha_compare == hoy_local:
            hora_actual = timezone.localtime(timezone.now()).time()
            if hora_ini <= hora_actual:
                return JsonResponse(
                    {
                        "mensaje": (
                            f"La hora de inicio ({hora_ini_str}) ya pasó. "
                            f"Actualmente son las {hora_actual.strftime('%H:%M')}. "
                            f"Selecciona una hora futura."
                        )
                    },
                    status=400,
                )

        # ── Periodo activo ───────────────────────────────────────────────────
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response

        if fecha < periodo_activo.fecha_inicio or fecha > periodo_activo.fecha_fin:
            return JsonResponse(
                {
                    "mensaje": (
                        f"La fecha debe estar dentro del periodo activo "
                        f"({periodo_activo.codigo}: "
                        f"{periodo_activo.fecha_inicio} – {periodo_activo.fecha_fin})"
                    )
                },
                status=400,
            )

        # ── Verificar que el docente tenga bloques en ese rango ─────────────
        bloques_en_rango = BloqueHorario.objects.filter(
            fecha=fecha,
            hora_inicio__lt=hora_fin_,
            hora_fin__gt=hora_ini,
        ).filter(
            Q(horario__docente=request.user, horario__periodo=periodo_activo) |
            Q(
                horario_adicional__docente=request.user,
                horario_adicional__periodo=periodo_activo,
                horario_adicional__activo=True,
            )
        )

        if not bloques_en_rango.exists():
            return JsonResponse(
                {
                    "mensaje": (
                        "No tienes bloques de horario en ese rango para la fecha indicada. "
                        "Verifica que tengas un horario (regular o adicional) configurado."
                    )
                },
                status=400,
            )

        # ── Verificar cancelación solapada existente ─────────────────────────
        cancelacion_existente = CancelacionBloque.objects.filter(
            docente=request.user,
            periodo=periodo_activo,
            fecha=fecha,
            hora_inicio__lt=hora_fin_,
            hora_fin__gt=hora_ini,
        ).first()

        if cancelacion_existente:
            return JsonResponse(
                {
                    "mensaje": (
                        f"Ya existe una cancelación que se solapa con ese rango: "
                        f"{cancelacion_existente.hora_inicio.strftime('%H:%M')} – "
                        f"{cancelacion_existente.hora_fin.strftime('%H:%M')} "
                        f"(motivo: {cancelacion_existente.motivo}). "
                        f"Elimínala primero si deseas modificarla."
                    )
                },
                status=400,
            )

        # ── Cancelar asesorías afectadas ─────────────────────────────────────
        asesorias_afectadas = Asesoria.objects.filter(
            docente=request.user,
            estado__in=["Aprobada", "En curso"],
        ).filter(
            bloques_horario__fecha=fecha,
            bloques_horario__hora_inicio__lt=hora_fin_,
            bloques_horario__hora_fin__gt=hora_ini,
        ).distinct()

        ids_cancelados          = []
        errores_correo          = []
        estudiantes_notificados = 0

        with transaction.atomic():
            for asesoria in asesorias_afectadas:
                estudiante     = asesoria.estudiante
                asignatura_nom = asesoria.asignatura.nombre

                # ── Construir lista de dicts con TODOS los bloques de la asesoría ──
                bloques_info = [
                    {
                        'fecha':       _formatear_fecha_es(b.bloque_horario.fecha),
                        'hora_inicio': _formatear_hora_12h(b.bloque_horario.hora_inicio),
                        'hora_fin':    _formatear_hora_12h(b.bloque_horario.hora_fin),
                        'lugar':       b.bloque_horario.lugar,
                    }
                    for b in asesoria.bloques_asesoria.select_related('bloque_horario')
                                                    .order_by(
                                                        'bloque_horario__fecha',
                                                        'bloque_horario__hora_inicio'
                                                    )
                ]

                # ── Cancelar la asesoría ─────────────────────────────────────
                asesoria.estado = "Cancelada"
                asesoria.cancelada_por = "Docente"
                asesoria.fecha_cancelacion = timezone.now()
                asesoria.motivo_cancelacion = motivo
                asesoria.descripcion_cancelacion = descripcion if motivo == "Otro" and descripcion else None
                asesoria.save()
                ids_cancelados.append(asesoria.id)

                # ── Notificar al estudiante por correo HTML ──────────────────
                try:
                    context = {
                        'nombre_estudiante': estudiante.nombre_usuario,
                        'nombre_docente':    request.user.nombre_usuario,
                        'asignatura':        asignatura_nom,
                        'motivo':            motivo,
                        'descripcion':       descripcion or None,
                        'bloques':           bloques_info,
                    }

                    html_content = render_to_string(
                        'emails/cancelar_bloque_docente.html', context
                    )

                    msg = EmailMultiAlternatives(
                        subject="Cancelación de asesoría programada — Academic Advising",
                        body="",
                        from_email="academicadvisingcesmag@gmail.com",
                        to=[estudiante.correo],
                    )
                    msg.attach_alternative(html_content, "text/html")

                    logo_paths = {
                        'logo_cesmag': os.path.join(
                            settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'
                        ),
                        'logo_app': os.path.join(
                            settings.BASE_DIR, 'static', 'img', 'logo2.png'
                        ),
                    }
                    for cid, path in logo_paths.items():
                        with open(path, 'rb') as f:
                            img = MIMEImage(f.read())
                            img.add_header('Content-ID', f'<{cid}>')
                            img.add_header(
                                'Content-Disposition', 'inline',
                                filename=os.path.basename(path)
                            )
                            msg.attach(img)

                    msg.send(fail_silently=False)
                    estudiantes_notificados += 1

                except Exception as e_mail:
                    errores_correo.append(
                        f"No se pudo notificar a {estudiante.correo}: {str(e_mail)}"
                    )

            # ── Crear registro de cancelación ────────────────────────────────
            cancelacion = CancelacionBloque.objects.create(
                docente=request.user,
                periodo=periodo_activo,
                fecha=fecha,
                hora_inicio=hora_ini,
                hora_fin=hora_fin_,
                motivo=motivo,
                descripcion=descripcion,
                asesorias_canceladas=ids_cancelados,
            )

        # ── Respuesta ────────────────────────────────────────────────────────
        respuesta = {
            "mensaje":                 "Cancelación registrada exitosamente.",
            "cancelacion_id":          cancelacion.id,
            "fecha":                   fecha_str,
            "rango":                   f"{hora_ini_str} – {hora_fin_str}",
            "asesorias_canceladas":    len(ids_cancelados),
            "estudiantes_notificados": estudiantes_notificados,
            "bloques_bloqueados":      bloques_en_rango.count(),
        }
        if errores_correo:
            respuesta["advertencias_correo"] = errores_correo

        return JsonResponse(respuesta, status=201)

    except json.JSONDecodeError:
        return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)


# ---------------------------------------------------------------------------


@csrf_exempt
def listar_cancelaciones_docente(request):
    """
    Devuelve todas las cancelaciones del docente autenticado en el periodo activo.

    Método: GET
    Rol requerido: Docente

    Query params opcionales:
      - fecha:    YYYY-MM-DD  → filtra por día específico
      - proximas: true        → solo cancelaciones con fecha >= hoy

    Respuesta:
    {
        "cancelaciones": [
            {
                "id":                   <int>,
                "fecha":                "YYYY-MM-DD",
                "hora_inicio":          "HH:MM",
                "hora_fin":             "HH:MM",
                "motivo":               "...",
                "descripcion":          "...",
                "fecha_creacion":       "YYYY-MM-DD HH:MM",
                "asesorias_canceladas": <int>,
                "bloques_bloqueados":   <int>
            },
            ...
        ],
        "periodo_activo": "XXXX-X"
    }
    """
    if request.method != "GET":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)

    if not request.user.is_authenticated or request.user.rol != "Docente":
        return JsonResponse({"mensaje": "No autorizado"}, status=403)

    try:
        periodo_activo, error_response = validar_periodo_activo()
        if error_response:
            return error_response

        cancelaciones = CancelacionBloque.objects.filter(
            docente=request.user,
            periodo=periodo_activo,
        )

        # Filtros opcionales
        fecha_param = request.GET.get("fecha")
        if fecha_param:
            try:
                cancelaciones = cancelaciones.filter(
                    fecha=datetime.strptime(fecha_param, "%Y-%m-%d").date()
                )
            except ValueError:
                return JsonResponse({"mensaje": "Formato de fecha inválido. Use YYYY-MM-DD"}, status=400)

        if request.GET.get("proximas", "").lower() == "true":
            cancelaciones = cancelaciones.filter(fecha__gte=timezone.now().date())

        data = []
        for c in cancelaciones:
            bloques_count = BloqueHorario.objects.filter(
                fecha=c.fecha,
                hora_inicio__lt=c.hora_fin,
                hora_fin__gt=c.hora_inicio,
            ).filter(
                Q(horario__docente=request.user) |
                Q(horario_adicional__docente=request.user)
            ).count()

            data.append({
                "id":                        c.id,
                "fecha":                     c.fecha.strftime("%Y-%m-%d"),
                "hora_inicio":               c.hora_inicio.strftime("%H:%M"),
                "hora_fin":                  c.hora_fin.strftime("%H:%M"),
                "motivo":                    c.motivo,
                "descripcion":               c.descripcion or "",
                "fecha_creacion":            c.fecha_creacion.strftime("%Y-%m-%d %H:%M"),
                "asesorias_canceladas_count": len(c.asesorias_canceladas),   
                "bloques_bloqueados_count":   bloques_count, 
                "es_pasada":                 c.fecha < timezone.now().date(),                 
            })

        return JsonResponse(
            {"cancelaciones": data, "periodo_activo": periodo_activo.codigo},
            status=200,
        )

    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)


# ---------------------------------------------------------------------------


@csrf_exempt
def eliminar_cancelacion_bloque(request, cancelacion_id):
    if request.method != "DELETE":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)

    if not request.user.is_authenticated or request.user.rol != "Docente":
        return JsonResponse({"mensaje": "No autorizado"}, status=403)

    try:
        cancelacion = CancelacionBloque.objects.get(
            id=cancelacion_id,
            docente=request.user,
        )
    except CancelacionBloque.DoesNotExist:
        return JsonResponse({"mensaje": "Cancelación no encontrada"}, status=404)

    bloques_liberados = BloqueHorario.objects.filter(
        fecha=cancelacion.fecha,
        hora_inicio__lt=cancelacion.hora_fin,
        hora_fin__gt=cancelacion.hora_inicio,
    ).filter(
        Q(horario__docente=request.user) |
        Q(horario_adicional__docente=request.user)
    ).count()

    # Obtener los estudiantes afectados ANTES de eliminar
    asesorias_canceladas_ids = cancelacion.asesorias_canceladas or []
    asesorias_afectadas = Asesoria.objects.filter(
        id__in=asesorias_canceladas_ids
    ).select_related('estudiante', 'asignatura')

    errores_correo = []
    estudiantes_notificados = 0

    # Eliminar la cancelación primero para liberar los bloques
    cancelacion.delete()

    # Notificar a los estudiantes afectados
    for asesoria in asesorias_afectadas:
        estudiante = asesoria.estudiante
        asignatura_nom = asesoria.asignatura.nombre

        # Construir info de los bloques que se reactivaron
        bloques_info = [
            {
                'fecha':       _formatear_fecha_es(b.bloque_horario.fecha),
                'hora_inicio': _formatear_hora_12h(b.bloque_horario.hora_inicio),
                'hora_fin':    _formatear_hora_12h(b.bloque_horario.hora_fin),
                'lugar':       b.bloque_horario.lugar,
            }
            for b in asesoria.bloques_asesoria.select_related('bloque_horario')
                                              .order_by(
                                                  'bloque_horario__fecha',
                                                  'bloque_horario__hora_inicio'
                                              )
        ]

        try:
            context = {
                'nombre_estudiante': estudiante.nombre_usuario,
                'nombre_docente':    request.user.nombre_usuario,
                'asignatura':        asignatura_nom,
                'bloques':           bloques_info,
                'fecha_cancelacion': _formatear_fecha_es(cancelacion.fecha),
                'hora_inicio':       _formatear_hora_12h(cancelacion.hora_inicio),
                'hora_fin':          _formatear_hora_12h(cancelacion.hora_fin),
            }

            html_content = render_to_string(
                'emails/reactivar_bloque_docente.html', context
            )

            msg = EmailMultiAlternatives(
                subject="Tu docente ha reactivado su horario — Academic Advising",
                body="",
                from_email="academicadvisingcesmag@gmail.com",
                to=[estudiante.correo],
            )
            msg.attach_alternative(html_content, "text/html")

            logo_paths = {
                'logo_cesmag': os.path.join(
                    settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'
                ),
                'logo_app': os.path.join(
                    settings.BASE_DIR, 'static', 'img', 'logo2.png'
                ),
            }
            for cid, path in logo_paths.items():
                with open(path, 'rb') as f:
                    img = MIMEImage(f.read())
                    img.add_header('Content-ID', f'<{cid}>')
                    img.add_header(
                        'Content-Disposition', 'inline',
                        filename=os.path.basename(path)
                    )
                    msg.attach(img)

            msg.send(fail_silently=False)
            estudiantes_notificados += 1

        except Exception as e_mail:
            errores_correo.append(
                f"No se pudo notificar a {estudiante.correo}: {str(e_mail)}"
            )

    respuesta = {
        "mensaje": (
            f"Horario reactivado correctamente. "
            f"{bloques_liberados} bloque(s) vuelven a estar disponibles. "
            f"Las {len(asesorias_canceladas_ids)} asesoría(s) previamente canceladas "
            f"no se restauran automáticamente."
        ),
        "bloques_liberados":        bloques_liberados,
        "asesorias_ya_canceladas":  len(asesorias_canceladas_ids),
        "estudiantes_notificados":  estudiantes_notificados,
    }
    if errores_correo:
        respuesta["advertencias_correo"] = errores_correo

    return JsonResponse(respuesta, status=200)


# ---------------------------------------------------------------------------


@csrf_exempt
def verificar_bloque_cancelado(request):
    """
    Endpoint auxiliar: indica si un slot de tiempo está bloqueado por una cancelación.
    Usado por el frontend al construir la vista de horarios disponibles.

    Método: GET
    Query params: docente_id, fecha (YYYY-MM-DD), hora_inicio (HH:MM), hora_fin (HH:MM)

    Respuesta:
    { "cancelado": true/false }
    """
    if request.method != "GET":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)

    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)

    docente_id   = request.GET.get("docente_id")
    fecha_str    = request.GET.get("fecha")
    hora_ini_str = request.GET.get("hora_inicio")
    hora_fin_str = request.GET.get("hora_fin")

    if not all([docente_id, fecha_str, hora_ini_str, hora_fin_str]):
        return JsonResponse(
            {"mensaje": "Parámetros requeridos: docente_id, fecha, hora_inicio, hora_fin"},
            status=400,
        )

    try:
        fecha     = datetime.strptime(fecha_str,    "%Y-%m-%d").date()
        hora_ini  = datetime.strptime(hora_ini_str, "%H:%M").time()
        hora_fin_ = datetime.strptime(hora_fin_str, "%H:%M").time()
    except ValueError:
        return JsonResponse({"mensaje": "Formato de fecha/hora inválido"}, status=400)

    esta_cancelado = CancelacionBloque.objects.filter(
        docente_id=docente_id,
        fecha=fecha,
        hora_inicio__lt=hora_fin_,
        hora_fin__gt=hora_ini,
    ).exists()

    return JsonResponse({"cancelado": esta_cancelado}, status=200)


@csrf_exempt
def gestionar_grupos_investigacion(request):
    """
    GET  → Lista todos los grupos de investigación del periodo activo
           (con filtros opcionales por asignatura, docente y estado).
    POST → Crea un nuevo grupo de investigación.

    Acceso: solo Director de Ing.Sistemas
    """
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)

    periodo_activo, error_response = validar_periodo_activo()
    if error_response:
        return error_response

    autorizado, resultado = _es_director_sistemas(request.user, periodo_activo)
    if not autorizado:
        return JsonResponse({"mensaje": resultado}, status=403)

    # ──────────────────────────────────────────────────────────────
    # GET – Listar grupos
    # ──────────────────────────────────────────────────────────────
    if request.method == "GET":
        try:
            grupos = GrupoInvestigacion.objects.filter(
                periodo=periodo_activo
            ).prefetch_related("estudiantes").select_related(
                "asignatura", "docente", "periodo"
            )

            # Filtros opcionales
            asignatura_id = request.GET.get("asignatura_id")
            docente_id    = request.GET.get("docente_id")
            estado        = request.GET.get("estado")

            if asignatura_id:
                grupos = grupos.filter(asignatura_id=asignatura_id)
            if docente_id:
                grupos = grupos.filter(docente_id=docente_id)
            if estado:
                grupos = grupos.filter(estado=estado)

            data = []
            for grupo in grupos:
                data.append({
                    "id":              grupo.id,
                    "nombre_proyecto": grupo.nombre_proyecto or "",
                    "estado":          grupo.estado,
                    "periodo":         grupo.periodo.codigo,
                    "asignatura": {
                        "id":     grupo.asignatura.id,
                        "nombre": grupo.asignatura.nombre,
                        "area":   grupo.asignatura.area.nombre,
                    },
                    "docente": {
                        "id":             grupo.docente.id,
                        "nombre_usuario": grupo.docente.nombre_usuario,
                        "correo":         grupo.docente.correo,
                    },
                    "estudiantes": [
                        {
                            "id":             e.id,
                            "nombre_usuario": e.nombre_usuario,
                            "correo":         e.correo,
                            "semestre":       e.semestre or "",
                            "grupo":          e.grupo or "",
                        }
                        for e in grupo.estudiantes.all()
                    ],
                    "fecha_creacion":     grupo.fecha_creacion.strftime("%Y-%m-%d %H:%M"),
                    "fecha_modificacion": grupo.fecha_modificacion.strftime("%Y-%m-%d %H:%M"),
                    "total_asesorias": grupo.asesorias.count(),
                    "asesorias_activas": grupo.asesorias.filter(
                        estado__in=["Aprobada", "En curso"]
                    ).count(),
                    "es_clon": grupo.grupo_origen_id is not None,
                    "grupo_origen_id": grupo.grupo_origen_id,
                })

            return JsonResponse({"grupos": data, "periodo_activo": periodo_activo.codigo})

        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    # ──────────────────────────────────────────────────────────────
    # POST – Crear grupo
    # ──────────────────────────────────────────────────────────────
    elif request.method == "POST":
        try:
            data = json.loads(request.body)

            asignatura_id   = data.get("asignatura_id")
            docente_id      = data.get("docente_id")
            estudiantes_ids = data.get("estudiantes_ids", [])
            nombre_proyecto = (data.get("nombre_proyecto") or "").strip() or None
            estado          = data.get("estado", "Activo")

            # ── Campos obligatorios ──────────────────────────────────────────
            if not nombre_proyecto:
                return JsonResponse({"mensaje": "El nombre del proyecto es obligatorio"}, status=400)
            if not asignatura_id:
                return JsonResponse({"mensaje": "asignatura_id es obligatorio"}, status=400)
            if not docente_id:
                return JsonResponse({"mensaje": "docente_id es obligatorio"}, status=400)
            if not estudiantes_ids:
                return JsonResponse(
                    {"mensaje": "Debe incluir al menos un estudiante (máximo 3)"},
                    status=400,
                )

            # ── Validar cantidad de estudiantes ──────────────────────────────
            if not (1 <= len(estudiantes_ids) <= 3):
                return JsonResponse(
                    {"mensaje": "Un grupo debe tener entre 1 y 3 estudiantes"},
                    status=400,
                )

            # ── Sin estudiantes duplicados en la lista enviada ───────────────
            if len(estudiantes_ids) != len(set(estudiantes_ids)):
                return JsonResponse(
                    {"mensaje": "La lista de estudiantes contiene IDs repetidos"},
                    status=400,
                )

            # ── Estado válido ────────────────────────────────────────────────
            estados_validos = [e[0] for e in GrupoInvestigacion.ESTADOS]
            if estado not in estados_validos:
                return JsonResponse(
                    {"mensaje": f"Estado inválido. Opciones: {', '.join(estados_validos)}"},
                    status=400,
                )

            # ── Obtener y validar asignatura ─────────────────────────────────
            try:
                asignatura = Asignatura.objects.get(id=asignatura_id, periodo=periodo_activo)
            except Asignatura.DoesNotExist:
                return JsonResponse(
                    {"mensaje": "La asignatura no existe o no pertenece al periodo activo"},
                    status=404,
                )

            # ── La asignatura debe pertenecer al área de investigación ────────
            if "investigación" not in asignatura.area.nombre.lower() and \
               "investigacion" not in asignatura.area.nombre.lower():
                return JsonResponse(
                    {
                        "mensaje": (
                            f"La asignatura '{asignatura.nombre}' no pertenece al área de "
                            f"investigación (área actual: '{asignatura.area.nombre}')"
                        )
                    },
                    status=400,
                )

            # ── Obtener y validar docente ────────────────────────────────────
            try:
                docente = Usuario.objects.get(id=docente_id, rol="Docente")
            except Usuario.DoesNotExist:
                return JsonResponse(
                    {"mensaje": "El docente no existe o no tiene rol Docente"},
                    status=404,
                )

            # ── Docente activo en el periodo ─────────────────────────────────
            if not UsuarioPeriodo.objects.filter(
                usuario=docente, periodo=periodo_activo, rol="Docente"
            ).exists():
                return JsonResponse(
                    {"mensaje": "El docente no está activo en el periodo activo"},
                    status=400,
                )

            # ── Docente asociado a la asignatura ─────────────────────────────
            docentes_asignatura = asignatura.get_docentes()
            if not docentes_asignatura.filter(id=docente.id).exists():
                return JsonResponse(
                    {
                        "mensaje": (
                            f"El docente '{docente.nombre_usuario}' no está asociado "
                            f"a la asignatura '{asignatura.nombre}'"
                        )
                    },
                    status=400,
                )

            # ── Obtener y validar estudiantes ────────────────────────────────
            estudiantes_objs = []
            errores = []

            for est_id in estudiantes_ids:
                try:
                    est = Usuario.objects.get(id=est_id, rol="Estudiante")
                except Usuario.DoesNotExist:
                    errores.append(f"ID {est_id}: no existe o no tiene rol Estudiante")
                    continue

                # Estudiante activo en el periodo
                if not UsuarioPeriodo.objects.filter(
                    usuario=est, periodo=periodo_activo
                ).exists():
                    errores.append(
                        f"ID {est_id} ({est.nombre_usuario}): "
                        f"no está activo en el periodo activo"
                    )
                    continue

                # ── El estudiante no puede estar en otro grupo ACTIVO del mismo periodo ───────
                grupo_existente = GrupoInvestigacion.objects.filter(
                    periodo=periodo_activo,
                    estudiantes=est,
                    estado="Activo",
                ).first()

                if grupo_existente:
                    errores.append(
                        f"{est.nombre_usuario} ya está en otro grupo activo de investigación."
                    )
                    continue
                estudiantes_objs.append(est)

            if errores:
                return JsonResponse(
                    {"mensaje": "Errores en los estudiantes proporcionados", "errores": errores},
                    status=400,
                )

            # ── Crear el grupo ───────────────────────────────────────────────
            with transaction.atomic():
                grupo = GrupoInvestigacion.objects.create(
                    nombre_proyecto=nombre_proyecto,
                    periodo=periodo_activo,
                    asignatura=asignatura,
                    docente=docente,
                    estado=estado,
                )
                grupo.estudiantes.set(estudiantes_objs)

            return JsonResponse(
                {
                    "mensaje":       "Grupo de investigación creado exitosamente",
                    "id":            grupo.id,
                    "nombre_proyecto": grupo.nombre_proyecto or "",
                    "estado":        grupo.estado,
                    "asignatura":    asignatura.nombre,
                    "docente":       docente.nombre_usuario,
                    "estudiantes":   [e.nombre_usuario for e in estudiantes_objs],
                    "periodo":       periodo_activo.codigo,
                },
                status=201,
            )

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    return JsonResponse({"mensaje": "Método no permitido"}, status=405)

@csrf_exempt
def detalle_grupo_investigacion(request, grupo_id):
    """
    GET    → Detalle completo de un grupo (incluye asesorías asociadas).
    PUT    → Actualiza nombre, docente, estudiantes y/o estado del grupo.
    DELETE → Elimina el grupo si no tiene asesorías asociadas.

    Acceso: solo Director de Ing.Sistemas
    """
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)

    periodo_activo, error_response = validar_periodo_activo()
    if error_response:
        return error_response

    autorizado, resultado = _es_director_sistemas(request.user, periodo_activo)
    if not autorizado:
        return JsonResponse({"mensaje": resultado}, status=403)

    # ── Obtener el grupo ──────────────────────────────────────────────────────
    try:
        grupo = GrupoInvestigacion.objects.prefetch_related("estudiantes").select_related(
            "asignatura__area", "docente", "periodo"
        ).get(id=grupo_id, periodo=periodo_activo)
    except GrupoInvestigacion.DoesNotExist:
        return JsonResponse(
            {"mensaje": "Grupo no encontrado o no pertenece al periodo activo"},
            status=404,
        )

    # ──────────────────────────────────────────────────────────────
    # GET – Detalle
    # ──────────────────────────────────────────────────────────────
    if request.method == "GET":
        asesorias = grupo.asesorias.select_related(
            "docente", "asignatura"
        ).prefetch_related("bloques_horario").order_by("-fecha_solicitud")

        asesorias_data = []
        for ase in asesorias:
            primer_bloque = ase.bloques_horario.order_by("fecha", "hora_inicio").first()
            asesorias_data.append({
                "id":              ase.id,
                "estado":          ase.estado,
                "fecha_solicitud": ase.fecha_solicitud.strftime("%Y-%m-%d %H:%M"),
                "asignatura":      ase.asignatura.nombre,
                "docente":         ase.docente.nombre_usuario,
                "primer_bloque": {
                    "fecha":       primer_bloque.fecha.strftime("%Y-%m-%d")
                                   if primer_bloque else None,
                    "hora_inicio": primer_bloque.hora_inicio.strftime("%H:%M")
                                   if primer_bloque else None,
                } if primer_bloque else None,
                "asistencia_estudiante": ase.asistencia_estudiante,
                "asistencia_docente":    ase.asistencia_docente,
            })

        data = {
            "id":              grupo.id,
            "nombre_proyecto": grupo.nombre_proyecto or "",
            "estado":          grupo.estado,
            "periodo":         grupo.periodo.codigo,
            "asignatura": {
                "id":       grupo.asignatura.id,
                "nombre":   grupo.asignatura.nombre,
                "semestre": grupo.asignatura.get_semestre_display(),
                "area":     grupo.asignatura.area.nombre,
            },
            "docente": {
                "id":             grupo.docente.id,
                "nombre_usuario": grupo.docente.nombre_usuario,
                "correo":         grupo.docente.correo,
            },
            "estudiantes": [
                {
                    "id":             e.id,
                    "nombre_usuario": e.nombre_usuario,
                    "correo":         e.correo,
                    "semestre":       e.semestre or "",
                    "grupo":          e.grupo or "",
                }
                for e in grupo.estudiantes.all()
            ],
            "fecha_creacion":     grupo.fecha_creacion.strftime("%Y-%m-%d %H:%M"),
            "fecha_modificacion": grupo.fecha_modificacion.strftime("%Y-%m-%d %H:%M"),
            "asesorias":          asesorias_data,
            "total_asesorias":    len(asesorias_data),
            "es_clon":            grupo.grupo_origen_id is not None,
            "grupo_origen_id":    grupo.grupo_origen_id,
        }
        return JsonResponse(data)

    # ──────────────────────────────────────────────────────────────
    # PUT – Editar grupo
    # ──────────────────────────────────────────────────────────────
    elif request.method == "PUT":
        try:
            # Grupos en estado terminal no pueden ser editados
            if grupo.estado in ["Finalizado", "Cancelado"]:
                return JsonResponse(
                    {
                        "mensaje": (
                            f"Este grupo se encuentra {grupo.estado.lower()} y no puede "
                            f"ser modificado. Si necesitas realizar cambios, utiliza la "
                            f"opción de clonar grupo."
                        )
                    },
                    status=400,
                )

            data = json.loads(request.body)
            cambios = False

            # ── Grupos derivados: solo se permite cambiar el nombre ──────────────
            es_clon = grupo.grupo_origen_id is not None
            if es_clon:
                campos_bloqueados = [k for k in data if k in ("docente_id", "estudiantes_ids")]
                if campos_bloqueados:
                    return JsonResponse(
                        {
                            "mensaje": (
                                "Este grupo es una continuación de uno anterior. "
                                "Para mantener la coherencia, no es posible modificar "
                                "el docente ni los estudiantes. "
                                "Puedes cambiar el nombre del proyecto."
                            )
                        },
                        status=400,
                    )

            # ── Nombre del proyecto (obligatorio) ───────────────────────────────
            if "nombre_proyecto" in data:
                nuevo_nombre = (data["nombre_proyecto"] or "").strip() if isinstance(data["nombre_proyecto"], (str, type(None))) else ""
                if not nuevo_nombre:
                    return JsonResponse({"mensaje": "El nombre del proyecto no puede quedar vacío"}, status=400)
                if grupo.nombre_proyecto != nuevo_nombre:
                    grupo.nombre_proyecto = nuevo_nombre
                    cambios = True

            # ── Estado ───────────────────────────────────────────────────────
            if "estado" in data:
                ESTADOS_FINALES = ["Finalizado", "Cancelado"]
 
                # Si el grupo ya está en estado terminal y se intenta cambiar el estado, bloquear.
                # Los demás campos del payload (nombre, docente, estudiantes) sí se procesan.
                if grupo.estado in ESTADOS_FINALES:
                    if data["estado"] != grupo.estado:
                        return JsonResponse(
                            {
                                "mensaje": (
                                    f"Un grupo {grupo.estado.lower()} no puede "
                                    f"cambiar de estado."
                                )
                            },
                            status=400,
                        )
                    # Si el estado enviado es igual al actual, no hay nada que cambiar.
 
                else:
                    # Grupo en estado Activo: validar y aplicar normalmente
                    estados_validos = [e[0] for e in GrupoInvestigacion.ESTADOS]
                    if data["estado"] not in estados_validos:
                        return JsonResponse(
                            {
                                "mensaje": (
                                    f"Estado inválido. "
                                    f"Opciones: {', '.join(estados_validos)}"
                                )
                            },
                            status=400,
                        )

                    # Bloquear paso a estado terminal si hay asesorías activas
                    if data["estado"] in ESTADOS_FINALES:
                        asesorias_activas = grupo.asesorias.filter(
                            estado__in=["Aprobada", "En curso"]
                        ).count()
                        if asesorias_activas > 0:
                            return JsonResponse(
                                {
                                    "mensaje": (
                                        f"No se puede {'finalizar' if data['estado'] == 'Finalizado' else 'cancelar'} "
                                        f"el grupo porque tiene {asesorias_activas} asesoría"
                                        f"{'s' if asesorias_activas > 1 else ''} activa"
                                        f"{'s' if asesorias_activas > 1 else ''} "
                                        f"(en curso o aprobadas). "
                                        f"Todas deben estar finalizadas o canceladas primero."
                                    )
                                },
                                status=400,
                            )

                    if grupo.estado != data["estado"]:
                        grupo.estado = data["estado"]
                        cambios = True

            # ── Docente ───────────────────────────────────────────────────────
            if "docente_id" in data:
                try:
                    nuevo_docente = Usuario.objects.get(
                        id=data["docente_id"], rol="Docente"
                    )
                except Usuario.DoesNotExist:
                    return JsonResponse(
                        {"mensaje": "El nuevo docente no existe o no tiene rol Docente"},
                        status=404,
                    )

                if not UsuarioPeriodo.objects.filter(
                    usuario=nuevo_docente, periodo=periodo_activo, rol="Docente"
                ).exists():
                    return JsonResponse(
                        {"mensaje": "El nuevo docente no está activo en el periodo activo"},
                        status=400,
                    )

                # Verificar que el docente esté asociado a la asignatura del grupo
                if not grupo.asignatura.get_docentes().filter(id=nuevo_docente.id).exists():
                    return JsonResponse(
                        {
                            "mensaje": (
                                f"El docente '{nuevo_docente.nombre_usuario}' no está "
                                f"asociado a la asignatura '{grupo.asignatura.nombre}'"
                            )
                        },
                        status=400,
                    )

                if grupo.docente_id != nuevo_docente.id:
                    grupo.docente = nuevo_docente
                    cambios = True

            # ── Estudiantes ───────────────────────────────────────────────────
            if "estudiantes_ids" in data:
                nuevos_ids = data["estudiantes_ids"]

                if not (1 <= len(nuevos_ids) <= 3):
                    return JsonResponse(
                        {"mensaje": "Un grupo debe tener entre 1 y 3 estudiantes"},
                        status=400,
                    )

                if len(nuevos_ids) != len(set(nuevos_ids)):
                    return JsonResponse(
                        {"mensaje": "La lista de estudiantes contiene IDs repetidos"},
                        status=400,
                    )

                nuevos_objs = []
                errores = []

                for est_id in nuevos_ids:
                    try:
                        est = Usuario.objects.get(id=est_id, rol="Estudiante")
                    except Usuario.DoesNotExist:
                        errores.append(f"ID {est_id}: no existe o no tiene rol Estudiante")
                        continue

                    if not UsuarioPeriodo.objects.filter(
                        usuario=est, periodo=periodo_activo
                    ).exists():
                        errores.append(
                            f"ID {est_id} ({est.nombre_usuario}): "
                            f"no está activo en el periodo activo"
                        )
                        continue

                    grupo_existente = GrupoInvestigacion.objects.filter(
                        periodo=periodo_activo,
                        estudiantes=est,
                        estado="Activo",
                    ).exclude(id=grupo.id).first()

                    if grupo_existente:
                        errores.append(
                            f"{est.nombre_usuario} ya está en otro grupo activo de investigación."
                        )
                        continue

                    nuevos_objs.append(est)

                if errores:
                    return JsonResponse(
                        {
                            "mensaje": "Errores en los estudiantes proporcionados",
                            "errores": errores,
                        },
                        status=400,
                    )

                # Comparar conjuntos para detectar si hubo cambio real
                ids_actuales = set(grupo.estudiantes.values_list("id", flat=True))
                if ids_actuales != set(nuevos_ids):
                    cambios = True
                # Siempre guardar los objetos validados para poder usarlos en el set()
                estudiantes_a_actualizar = nuevos_objs

            if not cambios and "estudiantes_ids" not in data:
                return JsonResponse(
                    {"mensaje": "No se realizaron cambios"}, status=200
                )

            with transaction.atomic():
                grupo.save()
                if "estudiantes_ids" in data:
                    # estudiantes_a_actualizar siempre está definido si llegamos aquí
                    grupo.estudiantes.set(estudiantes_a_actualizar)

            return JsonResponse(
                {
                    "mensaje":         "Grupo actualizado exitosamente",
                    "id":              grupo.id,
                    "nombre_proyecto": grupo.nombre_proyecto or "",
                    "estado":          grupo.estado,
                    "docente":         grupo.docente.nombre_usuario,
                    "estudiantes": [
                        e.nombre_usuario for e in grupo.estudiantes.all()
                    ],
                }
            )

        except json.JSONDecodeError:
            return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
        except Exception as e:
            return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)

    # ──────────────────────────────────────────────────────────────
    # DELETE – Eliminar grupo
    # ──────────────────────────────────────────────────────────────
    elif request.method == "DELETE":
        try:
            # Bloquear si el grupo tiene CUALQUIER asesoría registrada, sin importar su estado.
            # Si tiene historial de asesorías, debe finalizarse o cancelarse en su lugar.
            total = grupo.asesorias.count()
            if total > 0:
                return JsonResponse(
                    {
                        "mensaje": (
                            "No se puede eliminar el grupo porque tiene asesorías registradas. "
                            "Para archivarlo, finalícelo o cancélelo desde la tabla."
                        ),
                    },
                    status=400,
                )

            nombre = grupo.nombre_proyecto or f"Grupo ID {grupo.id}"
            grupo.delete()

            return JsonResponse(
                {"mensaje": f"Grupo '{nombre}' eliminado exitosamente"}
            )

        except Exception as e:
            return JsonResponse({"mensaje": f"Error al eliminar: {str(e)}"}, status=500)

@csrf_exempt
def obtener_grupo_investigacion_estudiante(request):
    """
    Devuelve si la asignatura es de investigación y, si aplica,
    el grupo activo del estudiante para esa asignatura y periodo.
    """
    if request.method != 'GET':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    if not request.user.is_authenticated or request.user.rol != 'Estudiante':
        return JsonResponse({'error': 'No autorizado'}, status=403)

    asignatura_id = request.GET.get('asignatura_id')
    if not asignatura_id:
        return JsonResponse({'error': 'asignatura_id requerido'}, status=400)

    periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()
    if not periodo_activo:
        return JsonResponse({'es_investigacion': False, 'grupo': None})

    try:
        asignatura = Asignatura.objects.get(id=asignatura_id, periodo=periodo_activo)
    except Asignatura.DoesNotExist:
        return JsonResponse({'error': 'Asignatura no encontrada'}, status=404)

    es_investigacion = _es_asignatura_investigacion(asignatura)

    if not es_investigacion:
        return JsonResponse({'es_investigacion': False, 'grupo': None})

    grupo = _get_grupo_investigacion(request.user, asignatura, periodo_activo)

    if not grupo:
        return JsonResponse({'es_investigacion': True, 'grupo': None})

    return JsonResponse({
        'es_investigacion': True,
        'grupo': {
            'id':              grupo.id,
            'nombre_proyecto': grupo.nombre_proyecto or '',
            'docente_id':      grupo.docente.id,
            'docente_nombre':  grupo.docente.nombre_usuario,
            'docente_correo':  grupo.docente.correo,
            'estudiantes': [
                {
                    'id':             e.id,
                    'nombre_usuario': e.nombre_usuario,
                    'correo':         e.correo,
                }
                for e in grupo.estudiantes.all()
            ],
        },
    })


@csrf_exempt
def clonar_grupo_investigacion(request, grupo_id):
    """
    POST → Crea un nuevo grupo Activo copiando los datos de un grupo existente.
 
    Campos copiados del original:
      - asignatura, docente, estudiantes
    Campos sobreponibles vía body JSON (todos opcionales):
      - nombre_proyecto  (si se omite, se copia el del original)
      - docente_id       (si se omite, se usa el del original)
      - estudiantes_ids  (si se omite, se usan los del original)
 
    El nuevo grupo siempre se crea con estado "Activo".
    El grupo original NO se modifica.
 
    Acceso: solo Director de Ing.Sistemas
    """
    if not request.user.is_authenticated:
        return JsonResponse({"mensaje": "No autorizado"}, status=401)
 
    if request.method != "POST":
        return JsonResponse({"mensaje": "Método no permitido"}, status=405)
 
    periodo_activo, error_response = validar_periodo_activo()
    if error_response:
        return error_response
 
    autorizado, resultado = _es_director_sistemas(request.user, periodo_activo)
    if not autorizado:
        return JsonResponse({"mensaje": resultado}, status=403)
 
    # ── Obtener el grupo original ─────────────────────────────────────────────
    try:
        grupo_original = GrupoInvestigacion.objects.prefetch_related(
            "estudiantes"
        ).select_related("asignatura", "docente", "periodo").get(id=grupo_id)
    except GrupoInvestigacion.DoesNotExist:
        return JsonResponse({"mensaje": "Grupo original no encontrado"}, status=404)
 
    try:
        data = json.loads(request.body) if request.body else {}
    except json.JSONDecodeError:
        return JsonResponse({"mensaje": "Datos inválidos"}, status=400)
 
    try:
        # ── Nombre del proyecto (obligatorio) ────────────────────────────────
        nombre_proyecto = data.get("nombre_proyecto", grupo_original.nombre_proyecto)
        if isinstance(nombre_proyecto, str):
            nombre_proyecto = nombre_proyecto.strip() or None
        if not nombre_proyecto:
            return JsonResponse({"mensaje": "nombre_proyecto es obligatorio"}, status=400)
 
        # ── Asignatura: siempre la misma que el original ──────────────────────
        # La asignatura debe pertenecer al periodo activo.
        try:
            asignatura = Asignatura.objects.get(
                id=grupo_original.asignatura_id,
                periodo=periodo_activo,
            )
        except Asignatura.DoesNotExist:
            return JsonResponse(
                {
                    "mensaje": (
                        "La asignatura del grupo original no existe en el "
                        "periodo activo. No se puede clonar."
                    )
                },
                status=400,
            )
 
        # ── Docente: siempre el mismo que el original ────────────────────────
        # La clonación garantiza continuidad; no se permite cambiar el docente.
        try:
            docente = Usuario.objects.get(id=grupo_original.docente_id, rol="Docente")
        except Usuario.DoesNotExist:
            return JsonResponse(
                {"mensaje": "El docente del grupo original no existe o no tiene rol Docente"},
                status=404,
            )

        if not UsuarioPeriodo.objects.filter(
            usuario=docente, periodo=periodo_activo, rol="Docente"
        ).exists():
            return JsonResponse(
                {"mensaje": "El docente del grupo original no está activo en el periodo activo"},
                status=400,
            )

        # ── Estudiantes: siempre los mismos que el original ──────────────────
        # La clonación garantiza continuidad; no se permite cambiar estudiantes.
        estudiantes_ids = list(
            grupo_original.estudiantes.values_list("id", flat=True)
        )
 
        if not (1 <= len(estudiantes_ids) <= 3):
            return JsonResponse(
                {"mensaje": "Un grupo debe tener entre 1 y 3 estudiantes"},
                status=400,
            )
 
        if len(estudiantes_ids) != len(set(estudiantes_ids)):
            return JsonResponse(
                {"mensaje": "La lista de estudiantes contiene IDs repetidos"},
                status=400,
            )
 
        estudiantes_objs = []
        errores = []
 
        for est_id in estudiantes_ids:
            try:
                est = Usuario.objects.get(id=est_id, rol="Estudiante")
            except Usuario.DoesNotExist:
                errores.append(f"ID {est_id}: no existe o no tiene rol Estudiante")
                continue
 
            if not UsuarioPeriodo.objects.filter(
                usuario=est, periodo=periodo_activo
            ).exists():
                errores.append(
                    f"{est.nombre_usuario}: no está activo en el periodo activo"
                )
                continue
 
            # Verificar que el estudiante NO esté ya en otro grupo ACTIVO
            # del mismo periodo (se permite si solo tiene grupos terminales)
            grupo_activo_existente = GrupoInvestigacion.objects.filter(
                periodo=periodo_activo,
                estudiantes=est,
                estado="Activo",
            ).first()
 
            if grupo_activo_existente:
                errores.append(
                    f"{est.nombre_usuario} ya está en otro grupo activo "
                    f"(ID {grupo_activo_existente.id})."
                )
                continue
 
            estudiantes_objs.append(est)
 
        if errores:
            return JsonResponse(
                {"mensaje": "Errores en los estudiantes", "errores": errores},
                status=400,
            )
 
        # ── Crear el nuevo grupo ──────────────────────────────────────────────
        with transaction.atomic():
            nuevo_grupo = GrupoInvestigacion.objects.create(
                nombre_proyecto=nombre_proyecto,
                periodo=periodo_activo,
                asignatura=asignatura,
                docente=docente,
                estado="Activo",
                grupo_origen=grupo_original,
            )
            nuevo_grupo.estudiantes.set(estudiantes_objs)
 
        return JsonResponse(
            {
                "mensaje": "Grupo clonado y creado exitosamente con estado Activo.",
                "grupo_original_id": grupo_original.id,
                "nuevo_grupo_id":    nuevo_grupo.id,
                "nombre_proyecto":   nuevo_grupo.nombre_proyecto or "",
                "asignatura":        asignatura.nombre,
                "docente":           docente.nombre_usuario,
                "estudiantes":       [e.nombre_usuario for e in estudiantes_objs],
                "periodo":           periodo_activo.codigo,
            },
            status=201,
        )
 
    except Exception as e:
        return JsonResponse({"mensaje": f"Error: {str(e)}"}, status=500)