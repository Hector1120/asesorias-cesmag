#models.py

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.conf import settings
from datetime import date
from django.core.exceptions import ValidationError
from django.db import transaction

class Periodo(models.Model):
    codigo = models.CharField(max_length=10, unique=True)  # Ejemplo: "2025-1"
    fecha_inicio = models.DateField()
    fecha_fin = models.DateField()
    activo = models.BooleanField(default=True)
    
    def __str__(self):
        return f"{self.codigo}"
    
    def clean(self):
        if self.fecha_inicio and self.fecha_fin and self.fecha_inicio >= self.fecha_fin:
            raise ValidationError("La fecha de inicio debe ser anterior a la fecha de fin")
    
    def delete(self, using=None, keep_parents=False):
        """
        Al eliminar el periodo:
        1. Se eliminan las relaciones con usuarios
        2. Se eliminan usuarios que NO tienen otros periodos Y no son Administradores
        3. Se actualizan los campos deprecados del modelo Usuario para reflejar 
        el ÚLTIMO periodo disponible (priorizando el activo si existe)
        """
        from django.contrib.auth import get_user_model
        from django.db.models import Max
        User = get_user_model()
        
        # Log opcional para debugging
        usuarios_asociados = self.usuarios.count()
        print(f"Eliminando periodo {self.codigo} con {usuarios_asociados} usuarios asociados")
        
        # Actualizar campos deprecados del modelo Usuario
        
        
        for usuario in self.usuarios.all():
            # Contar cuántos periodos tiene este usuario (excluyendo el actual que se va a eliminar)
            otros_periodos = usuario.periodos.exclude(id=self.id).count()
            
            # Si no tiene otros periodos y no es Administrador, se eliminará
            if otros_periodos == 0 and usuario.rol != 'Administrador':
                print(f"Eliminando usuario {usuario.correo} porque no tiene otros periodos")
                usuario.delete()
            else:
                # Si tiene otros periodos, actualizar campos deprecados
                # ESTRATEGIA: Buscar en este orden:
                # 1. Periodo activo (si existe)
                # 2. Periodo más reciente disponible
                
                periodo_para_usar = None
                
                # Intentar obtener periodo activo
                periodo_activo = Periodo.objects.filter(activo=True).exclude(id=self.id).first()
                if periodo_activo:
                    periodo_para_usar = periodo_activo
                else:
                    # Si no hay periodo activo, buscar el periodo más reciente
                    # (excluyendo el que se va a eliminar)
                    ultimo_periodo = Periodo.objects.exclude(id=self.id).order_by('-fecha_inicio').first()
                    periodo_para_usar = ultimo_periodo
                
                if periodo_para_usar:
                    try:
                        usuario_periodo = UsuarioPeriodo.objects.get(
                            usuario=usuario,
                            periodo=periodo_para_usar
                        )
                        
                        # Actualizar campos deprecados del modelo Usuario
                        usuario.semestre = usuario_periodo.semestre
                        usuario.grupo = usuario_periodo.grupo
                        usuario.subtipo_director = usuario_periodo.subtipo_director
                        usuario.subtipo_docente = usuario_periodo.subtipo_docente
                        usuario.save(update_fields=['semestre', 'grupo', 'subtipo_director', 'subtipo_docente'])
                        
                        
                        
                    except UsuarioPeriodo.DoesNotExist:
                        # El usuario no está en ningún periodo disponible, limpiar campos
                        usuario.semestre = None
                        usuario.grupo = None
                        usuario.subtipo_director = None
                        usuario.subtipo_docente = None
                        usuario.save(update_fields=['semestre', 'grupo', 'subtipo_director', 'subtipo_docente'])
                        
                else:
                    # No hay ningún periodo disponible, limpiar campos
                    usuario.semestre = None
                    usuario.grupo = None
                    usuario.subtipo_director = None
                    usuario.subtipo_docente = None
                    usuario.save(update_fields=['semestre', 'grupo', 'subtipo_director', 'subtipo_docente'])
                    
        
        # Continuar con la eliminación normal del periodo
        return super().delete(using=using, keep_parents=False)
    
    
    def expirar(self):
        """
        Marca el periodo como inactivo cuando su fecha_fin ha pasado.
        No elimina usuarios, solo cambia el estado.
        """
        from django.utils import timezone
        if timezone.now().date() > self.fecha_fin:
            self.activo = False
            self.save()
            print(f"Periodo {self.codigo} marcado como inactivo")
            return True
        return False
    
    def transferir_usuarios_desde(self, periodo_origen, usuarios_ids=None, actualizar_datos=None):
        """
        Transfiere usuarios desde otro periodo a este periodo.
        
        Args:
            periodo_origen: Periodo desde donde transferir
            usuarios_ids: Lista de IDs de usuarios a transferir (None = todos)
            actualizar_datos: Dict con actualizaciones por usuario {user_id: {'semestre': '3', ...}}
        
        Returns:
            Dict con resultados de la transferencia
        """
        if not self.activo:
            raise ValidationError("Solo se puede transferir a un periodo activo")
        
        # Obtener usuarios a transferir
        if usuarios_ids:
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo_origen,
                usuario_id__in=usuarios_ids
            ).select_related('usuario')
        else:
            usuarios_periodo = UsuarioPeriodo.objects.filter(
                periodo=periodo_origen
            ).select_related('usuario')
        
        resultados = {
            'transferidos': 0,
            'actualizados': 0,
            'errores': [],
        }
        
        with transaction.atomic():
            for up in usuarios_periodo:
                try:
                    usuario = up.usuario
                    
                    datos_nuevos = {
                        'semestre': up.semestre,
                        'grupo': up.grupo,
                        'subtipo_docente': up.subtipo_docente,
                        'subtipo_director': up.subtipo_director,
                    }
                    
                    # Aplicar actualizaciones si se proporcionaron
                    if actualizar_datos and usuario.id in actualizar_datos:
                        datos_nuevos.update(actualizar_datos[usuario.id])
                    
                    # Crear o actualizar en el nuevo periodo
                    nuevo_up, created = UsuarioPeriodo.objects.get_or_create(
                        usuario=usuario,
                        periodo=self,
                        defaults=datos_nuevos
                    )
                    
                    if created:
                        resultados['transferidos'] += 1
                    else:
                        # Ya existía, actualizar datos
                        for key, value in datos_nuevos.items():
                            setattr(nuevo_up, key, value)
                        nuevo_up.save()
                        resultados['actualizados'] += 1
                        
                except Exception as e:
                    resultados['errores'].append({
                        'usuario_id': up.usuario.id,
                        'error': str(e)
                    })
        
        return resultados
    
    class Meta:
        ordering = ['-codigo']  # Ordenar por código de forma descendente


class UsuarioPeriodo(models.Model):
    """
    Modelo intermedio para almacenar información específica del usuario por periodo.
    Permite mantener historial de datos del usuario en cada periodo académico.
    """
    ROLES = [
        ("Estudiante", "Estudiante"),
        ("Docente", "Docente"),
        ("Administrador", "Administrador"),
        ("Director", "Director"),
    ]
    
    usuario = models.ForeignKey(
        'Usuario', 
        on_delete=models.CASCADE,
        related_name='usuario_periodos'
    )
    periodo = models.ForeignKey(
        'Periodo', 
        on_delete=models.CASCADE,
        related_name='periodo_usuarios'
    )
    
    rol = models.CharField(
        max_length=13, 
        choices=ROLES,
        help_text="Rol del usuario en este periodo específico"
    )
    
    # Datos específicos para Estudiantes (por periodo)
    semestre = models.CharField(
        max_length=2, 
        choices=[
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
        ],
        blank=True, 
        null=True
    )
    grupo = models.CharField(max_length=5, blank=True, null=True)
    
    # Datos específicos para Docentes (por periodo)
    subtipo_docente = models.CharField(max_length=50, blank=True, null=True)
    
    # Datos específicos para Directores (por periodo)
    subtipo_director = models.CharField(max_length=50, blank=True, null=True)
    
    # Metadatos
    fecha_registro = models.DateTimeField(auto_now_add=True)
    fecha_modificacion = models.DateTimeField(auto_now=True)
    activo = models.BooleanField(
        default=True,
        help_text="Indica si el usuario está activo en este periodo"
    )
    
    class Meta:
        unique_together = ('usuario', 'periodo')
        verbose_name = "Usuario en Periodo"
        verbose_name_plural = "Usuarios en Periodos"
        ordering = ['-periodo__codigo']
    
    def __str__(self):
        return f"{self.usuario.nombre_usuario} - {self.periodo.codigo} ({self.rol})"
    
    def clean(self):
        """Validaciones del modelo"""
        # Solo estudiantes pueden tener semestre y grupo
        if self.rol == 'Estudiante':
            if not self.semestre:
                raise ValidationError("Los estudiantes deben tener un semestre asignado")
        else:
            self.semestre = None
            self.grupo = None
        
        # Solo docentes pueden tener subtipo_docente
        if self.rol != 'Docente':
            self.subtipo_docente = None
        
        # Solo directores pueden tener subtipo_director
        if self.rol != 'Director':
            self.subtipo_director = None

class UsuarioManager(BaseUserManager):
    def create_user(self, correo, password=None, **extra_fields):
        if not correo:
            raise ValueError("El usuario debe tener un correo electrónico")
        if not extra_fields.get('nombre_usuario'):
            raise ValueError("El usuario debe tener un nombre")
        
        correo = self.normalize_email(correo)
        extra_fields.setdefault("rol", "Estudiante")

        # Extraer periodos si vienen en extra_fields
        periodos = extra_fields.pop('periodos', None)
        rol_para_periodo = extra_fields.get('rol', 'Estudiante')  

        user = self.model(correo=correo, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)

        # Asignar periodos después de guardar el usuario
        if periodos:
            for periodo in periodos:
                UsuarioPeriodo.objects.create(
                    usuario=user,
                    periodo=periodo,
                    rol=rol_para_periodo  
                )
        else:
            periodo_activo = Periodo.objects.filter(activo=True).first()
            if periodo_activo:
                UsuarioPeriodo.objects.create(
                    usuario=user,
                    periodo=periodo_activo,
                    rol=rol_para_periodo  
                )

        return user
    
    def create_superuser(self, correo, password=None, **extra_fields):
        # Permitir que usuarios con rol Director también sean superusuarios
        if extra_fields.get('rol') not in ['Administrador', 'Director']:
            extra_fields['rol'] = 'Administrador'  
        
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        
        return self.create_user(correo, password, **extra_fields)

class Usuario(AbstractBaseUser, PermissionsMixin):
    ROLES = [
        ("Estudiante", "Estudiante"),
        ("Docente", "Docente"),
        ("Administrador", "Administrador"),
        ("Director", "Director"),
    ]
    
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
    
    # Campos básicos del usuario (NO cambian entre periodos)
    nombre_usuario = models.CharField(max_length=100)
    correo = models.EmailField(unique=True)
    rol = models.CharField(max_length=13, choices=ROLES, default="Estudiante")
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    
    periodos = models.ManyToManyField(
        Periodo, 
        through='UsuarioPeriodo',
        related_name='usuarios', 
        blank=True,
        help_text="Periodos en los que el usuario ha estado registrado"
    )
    
    # DEPRECADOS: Estos campos se mantienen por compatibilidad pero NO deben usarse
    # En su lugar, usar los datos de UsuarioPeriodo
    semestre = models.CharField(max_length=2, choices=SEMESTRES, blank=True, null=True)
    grupo = models.CharField(max_length=5, blank=True, null=True)
    subtipo_director = models.CharField(max_length=50, blank=True, null=True)
    subtipo_docente = models.CharField(max_length=50, blank=True, null=True)
    
    objects = UsuarioManager()
    USERNAME_FIELD = "correo"
    REQUIRED_FIELDS = ["rol", "nombre_usuario"]
    
    def __str__(self):
        if self.nombre_usuario:
            return f"{self.nombre_usuario} - {self.correo} ({self.rol})"
        return f"{self.correo} ({self.rol})"
    
    # NUEVOS MÉTODOS PARA MANEJAR PERIODOS
    
    def get_datos_periodo(self, periodo=None):
        """
        Obtiene los datos del usuario para un periodo específico.
        Si no se especifica periodo, usa el periodo activo.
        """
        if periodo is None:
            periodo = Periodo.objects.filter(activo=True).first()
            if not periodo:
                return None
        
        try:
            usuario_periodo = UsuarioPeriodo.objects.get(
                usuario=self,
                periodo=periodo
            )
            return {
                'rol': usuario_periodo.rol, 
                'semestre': usuario_periodo.semestre,
                'grupo': usuario_periodo.grupo,
                'subtipo_docente': usuario_periodo.subtipo_docente,
                'subtipo_director': usuario_periodo.subtipo_director,
                'activo': usuario_periodo.activo,
            }
        except UsuarioPeriodo.DoesNotExist:
            return None
    
    def actualizar_datos_periodo(self, periodo=None, **datos):
        """
        Actualiza los datos del usuario para un periodo específico.
        Si no se especifica periodo, usa el periodo activo.
        SOLO actualiza el periodo especificado, no afecta otros periodos.
        
        IMPORTANTE: Este método actualiza TODOS los campos proporcionados,
        incluyendo los que deben limpiarse (valor vacío "")
        """
        if periodo is None:
            periodo = Periodo.objects.filter(activo=True).first()
            if not periodo:
                raise ValidationError("No hay periodo activo disponible")
        
        # Crear o actualizar el registro de UsuarioPeriodo
        usuario_periodo, created = UsuarioPeriodo.objects.get_or_create(
            usuario=self,
            periodo=periodo,
            defaults={'rol': datos.get('rol', self.rol)} 
        )
        
        # ACTUALIZAR ROL si se proporciona
        if 'rol' in datos:
            usuario_periodo.rol = datos['rol']
        
        # Campos de estudiante
        if 'semestre' in datos:
            usuario_periodo.semestre = datos['semestre'] or None
        if 'grupo' in datos:
            usuario_periodo.grupo = datos['grupo'] or None
        
        # Campos de docente
        if 'subtipo_docente' in datos:
            usuario_periodo.subtipo_docente = datos['subtipo_docente'] or None
        
        # Campos de director
        if 'subtipo_director' in datos:
            usuario_periodo.subtipo_director = datos['subtipo_director'] or None
        
        # Campo de estado
        if 'activo' in datos:
            usuario_periodo.activo = datos['activo']
        
        usuario_periodo.save()
        return usuario_periodo
    
    def get_periodo_actual(self):
        """Devuelve el UsuarioPeriodo del periodo activo"""
        periodo_activo = Periodo.objects.filter(activo=True).first()
        if not periodo_activo:
            return None
        
        try:
            return UsuarioPeriodo.objects.get(
                usuario=self,
                periodo=periodo_activo
            )
        except UsuarioPeriodo.DoesNotExist:
            return None
    
    def get_periodos_historicos(self):
        """Devuelve todos los UsuarioPeriodo de periodos inactivos"""
        return UsuarioPeriodo.objects.filter(
            usuario=self,
            periodo__activo=False
        ).select_related('periodo').order_by('-periodo__fecha_fin')
    
    def esta_en_periodo(self, periodo):
        """Verifica si el usuario está registrado en un periodo específico"""
        return UsuarioPeriodo.objects.filter(
            usuario=self,
            periodo=periodo
        ).exists()
    
    def transferir_a_periodo(self, periodo_destino, copiar_datos=True):
        """
        Transfiere al usuario a un nuevo periodo.
        Si copiar_datos=True, copia los datos del periodo actual al nuevo.
        """
        # Obtener datos del periodo actual si se van a copiar
        datos_actuales = None
        if copiar_datos:
            periodo_actual = self.get_periodo_actual()
            if periodo_actual:
                datos_actuales = {
                    'semestre': periodo_actual.semestre,
                    'grupo': periodo_actual.grupo,
                    'subtipo_docente': periodo_actual.subtipo_docente,
                    'subtipo_director': periodo_actual.subtipo_director,
                }
        
        # Crear registro en el nuevo periodo
        usuario_periodo, created = UsuarioPeriodo.objects.get_or_create(
            usuario=self,
            periodo=periodo_destino,
            defaults=datos_actuales if datos_actuales else {}
        )
        
        return usuario_periodo
    
    # Estas devuelven los datos del periodo ACTIVO
    
    @property
    def semestre_actual(self):
        """Semestre en el periodo activo"""
        datos = self.get_datos_periodo()
        return datos['semestre'] if datos else self.semestre
    
    @property
    def grupo_actual(self):
        """Grupo en el periodo activo"""
        datos = self.get_datos_periodo()
        return datos['grupo'] if datos else self.grupo
    
    @property
    def subtipo_docente_actual(self):
        """Subtipo de docente en el periodo activo"""
        datos = self.get_datos_periodo()
        return datos['subtipo_docente'] if datos else self.subtipo_docente
    
    @property
    def subtipo_director_actual(self):
        """Subtipo de director en el periodo activo"""
        datos = self.get_datos_periodo()
        return datos['subtipo_director'] if datos else self.subtipo_director


# HORARIOS REGULARES - Requieren permisos del Director
class Horario(models.Model):
    DIAS_SEMANA = [
        ("Lunes", "Lunes"),
        ("Martes", "Martes"),
        ("Miércoles", "Miércoles"),
        ("Jueves", "Jueves"),
        ("Viernes", "Viernes"),
    ]

    docente = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    periodo = models.ForeignKey(Periodo, on_delete=models.CASCADE, related_name='horarios')
    dia = models.CharField(max_length=10, choices=DIAS_SEMANA)
    fecha = models.DateField(default=date.today)  # Fecha específica del horario
    hora_inicio = models.TimeField()
    hora_fin = models.TimeField()

    class Meta:
        # Permitir múltiples horarios para el mismo día en el mismo periodo
        unique_together = ('docente', 'periodo', 'fecha', 'hora_inicio', 'hora_fin')
        verbose_name = "Horario Regular"
        verbose_name_plural = "Horarios Regulares"

    def __str__(self):
        return f"H.Regular {self.docente} - {self.dia} {self.hora_inicio} a {self.hora_fin} ({self.periodo})"
    
    def clean(self):
        if self.hora_inicio and self.hora_fin and self.hora_inicio >= self.hora_fin:
            raise ValidationError("La hora de inicio debe ser anterior a la hora de fin")
        
        # Validar que la fecha esté dentro del periodo
        if self.periodo and self.fecha:
            if self.fecha < self.periodo.fecha_inicio or self.fecha > self.periodo.fecha_fin:
                raise ValidationError(f"La fecha debe estar dentro del periodo {self.periodo.codigo}")


# HORARIOS ADICIONALES - NO requieren permisos del Director
class HorarioAdicional(models.Model):
    DIAS_SEMANA = [
        ("Lunes", "Lunes"),
        ("Martes", "Martes"),
        ("Miércoles", "Miércoles"),
        ("Jueves", "Jueves"),
        ("Viernes", "Viernes"),
    ]

    docente = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='horarios_adicionales')
    periodo = models.ForeignKey(Periodo, on_delete=models.CASCADE, related_name='horarios_adicionales')
    dia = models.CharField(max_length=10, choices=DIAS_SEMANA)
    fecha = models.DateField()  # Fecha específica del horario adicional
    hora_inicio = models.TimeField()
    hora_fin = models.TimeField()
    motivo = models.TextField(blank=True, null=True, help_text="Motivo del horario adicional")
    
    activo = models.BooleanField(default=True, help_text="Si el horario adicional está activo")
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_modificacion = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('docente', 'periodo', 'fecha', 'hora_inicio', 'hora_fin')
        verbose_name = "Horario Adicional"
        verbose_name_plural = "Horarios Adicionales"

    def __str__(self):
        return f"H.Adicional {self.docente} - {self.dia} {self.fecha} {self.hora_inicio} a {self.hora_fin}"
    
    def clean(self):
        if self.hora_inicio and self.hora_fin and self.hora_inicio >= self.hora_fin:
            raise ValidationError("La hora de inicio debe ser anterior a la hora de fin")
        
        # Validar que la fecha esté dentro del periodo
        if self.periodo and self.fecha:
            if self.fecha < self.periodo.fecha_inicio or self.fecha > self.periodo.fecha_fin:
                raise ValidationError(f"La fecha debe estar dentro del periodo {self.periodo.codigo}")
        
        # Validar que el día de la semana coincida con la fecha
        if self.fecha and self.dia:
            weekday_map = {
                0: 'Lunes',
                1: 'Martes',
                2: 'Miércoles',
                3: 'Jueves',
                4: 'Viernes',
                5: 'Sábado',
                6: 'Domingo'
            }
            dia_semana_python = self.fecha.weekday()
            dia_esperado = weekday_map[dia_semana_python]
            if self.dia != dia_esperado:
                raise ValidationError(f"El día seleccionado ({self.dia}) no coincide con el día de la fecha ({dia_esperado})")
    
class BloqueHorario(models.Model):
    # Relación con horario regular (requiere permisos)
    horario = models.ForeignKey(Horario, on_delete=models.CASCADE, related_name='bloques', null=True, blank=True)
    # Relación con horario adicional (no requiere permisos)
    horario_adicional = models.ForeignKey(HorarioAdicional, on_delete=models.CASCADE, related_name='bloques', null=True, blank=True)
    fecha = models.DateField()
    hora_inicio = models.TimeField()
    hora_fin = models.TimeField()
    lugar = models.CharField(max_length=200, help_text="Lugar de encuentro para la asesoría", default='No especificado')

    class Meta:
        # Restricciones para asegurar que un bloque pertenezca a uno y solo un tipo de horario
        constraints = [
            models.CheckConstraint(
                check=models.Q(horario__isnull=False) | models.Q(horario_adicional__isnull=False),
                name='bloque_debe_tener_horario'
            ),
            models.CheckConstraint(
                check=~(models.Q(horario__isnull=False) & models.Q(horario_adicional__isnull=False)),
                name='bloque_solo_un_tipo_horario'
            )
        ]
        # Unique constraint actualizado
        unique_together = ('fecha', 'hora_inicio', 'hora_fin', 'horario', 'horario_adicional')

    def __str__(self):
        if self.horario:
            return f"{self.horario} - {self.fecha} {self.hora_inicio} a {self.hora_fin} en {self.lugar}"
        elif self.horario_adicional:
            return f"{self.horario_adicional} - {self.fecha} {self.hora_inicio} a {self.hora_fin} en {self.lugar}"
        return f"Bloque sin horario - {self.fecha} {self.hora_inicio} a {self.hora_fin}"
    
    def clean(self):
        if self.hora_inicio and self.hora_fin and self.hora_inicio >= self.hora_fin:
            raise ValidationError("La hora de inicio debe ser anterior a la hora de fin")
        
        # Validar que solo uno de los tipos de horario esté asignado
        if self.horario and self.horario_adicional:
            raise ValidationError("Un bloque no puede pertenecer a ambos tipos de horario")
        
        if not self.horario and not self.horario_adicional:
            raise ValidationError("Un bloque debe pertenecer a algún tipo de horario")
        
        # Validar que la fecha del bloque coincida con la fecha del horario padre
        if self.horario and self.fecha and self.fecha != self.horario.fecha:
            raise ValidationError("La fecha del bloque debe coincidir con la fecha del horario padre")
            
        if self.horario_adicional and self.fecha and self.fecha != self.horario_adicional.fecha:
            raise ValidationError("La fecha del bloque debe coincidir con la fecha del horario adicional padre")
    
    def get_horario_parent(self):
        """Devuelve el horario padre (regular o adicional)"""
        return self.horario if self.horario else self.horario_adicional
    
    def es_adicional(self):
        """Indica si el bloque pertenece a un horario adicional"""
        return self.horario_adicional is not None
    
    def requiere_permisos(self):
        """Indica si el bloque pertenece a un horario que requiere permisos"""
        return self.horario is not None


# PERMISOS PARA HORARIOS REGULARES SOLAMENTE
class PermisoHorario(models.Model):
    horario = models.OneToOneField(Horario, on_delete=models.CASCADE)
    puede_editar = models.BooleanField(default=False)
    puede_eliminar = models.BooleanField(default=False)
    
    class Meta:
        verbose_name = "Permiso de horario"
        verbose_name_plural = "Permisos de horarios"
        
class PermisoDocente(models.Model):
    docente = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='permisos')
    puede_crear_horarios = models.BooleanField(default=False, help_text="Permiso para crear horarios regulares")
    
    class Meta:
        verbose_name = "Permiso de docente"
        verbose_name_plural = "Permisos de docentes"
    
    def __str__(self):
        return f"Permisos de {self.docente.correo}"
    
class Area(models.Model):
    nombre = models.CharField(max_length=100)
    periodo = models.ForeignKey(Periodo, on_delete=models.CASCADE, related_name='areas', null=True, blank=True)
    # Campo para identificar qué director creó esta área
    director_creador = models.ForeignKey(
        settings.AUTH_USER_MODEL, 
        on_delete=models.CASCADE,
        related_name='areas_creadas',
        limit_choices_to={'rol': 'Director'}
    )
    # Campo para almacenar el subtipo de director que creó el área
    subtipo_director = models.CharField(max_length=50)
    # Relación muchos a muchos con docentes que dictan en esta área
    docentes = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name='areas_asignadas',
        limit_choices_to={'rol': 'Docente'},
        blank=True
    )
    
    class Meta:
        unique_together = ('nombre', 'periodo', 'subtipo_director')
    
    def __str__(self):
        return f"{self.nombre} - {self.periodo}"
    
    def save(self, *args, **kwargs):
        # Si no se ha establecido el subtipo_director, obtenerlo del director_creador
        if not self.subtipo_director and self.director_creador and self.director_creador.subtipo_director:
            self.subtipo_director = self.director_creador.subtipo_director
        super().save(*args, **kwargs)

class Asignatura(models.Model):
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
    
    nombre = models.CharField(max_length=200)
    area = models.ForeignKey(Area, on_delete=models.CASCADE, related_name='asignaturas')
    periodo = models.ForeignKey(Periodo, on_delete=models.CASCADE, related_name='asignaturas', null=True, blank=True)
    semestre = models.CharField(max_length=2, choices=SEMESTRES)
    # Ahora docentes será un campo opcional, ya que por defecto usaremos los del área
    docentes = models.ManyToManyField(
        settings.AUTH_USER_MODEL, 
        related_name='asignaturas_dictadas',
        blank=True
    )
    # Indica si usa los docentes del área o tiene docentes específicos
    usar_docentes_area = models.BooleanField(default=True)
    
    # Campo para identificar qué director creó esta asignatura
    director_creador = models.ForeignKey(
        settings.AUTH_USER_MODEL, 
        on_delete=models.CASCADE,
        related_name='asignaturas_creadas',
        limit_choices_to={'rol': 'Director'}
    )
    # Campo para almacenar el subtipo de director que creó la asignatura
    subtipo_director = models.CharField(max_length=50)
    
    class Meta:
        unique_together = ('nombre', 'area', 'periodo', 'semestre')
    
    def __str__(self):
        return f"{self.nombre} - {self.get_semestre_display()} - {self.periodo}"
        
    def save(self, *args, **kwargs):
        # Si no se ha establecido el subtipo_director, obtenerlo del director_creador
        if not self.subtipo_director and self.director_creador and self.director_creador.subtipo_director:
            self.subtipo_director = self.director_creador.subtipo_director
        
        # Si no se especifica periodo, usar el periodo del área
        if not self.periodo_id and self.area_id:
            self.periodo = self.area.periodo
            
        super().save(*args, **kwargs)
        
    def clean(self):
        # Validar que el periodo de la asignatura coincida con el del área
        if self.area and self.periodo and self.area.periodo != self.periodo:
            raise ValidationError("El periodo de la asignatura debe coincidir con el periodo del área")
        
    def get_docentes(self):
        """Devuelve los docentes de la asignatura o los del área si usar_docentes_area es True"""
        if self.usar_docentes_area:
            return self.area.docentes.all()
        return self.docentes.all()

# Nuevo modelo para gestionar múltiples bloques de horario en una asesoría
class AsesoriaBloque(models.Model):
    # Estados de asistencia
    ESTADOS_ASISTENCIA = [
        ('Pendiente', 'Pendiente'),
        ('No asistió', 'No asistió'),
        ('Si asistió', 'Si asistió'),
    ]
    
    asesoria = models.ForeignKey('Asesoria', on_delete=models.CASCADE, related_name='bloques_asesoria')
    bloque_horario = models.ForeignKey('BloqueHorario', on_delete=models.CASCADE, related_name='asesorias_bloques')
    
    # SEPARACIÓN DE RESPONSABILIDADES
    # ============================================
    
    # REGISTRO DEL ESTUDIANTE (lo que registra el docente sobre el estudiante)
    asistencia_estudiante_por_docente = models.CharField(
        max_length=15, 
        choices=ESTADOS_ASISTENCIA, 
        default='Pendiente',
        help_text="Asistencia del estudiante registrada por el docente"
    )
    
    # REGISTRO DEL DOCENTE (lo que registra el docente sobre sí mismo)
    asistencia_docente_por_docente = models.CharField(
        max_length=15, 
        choices=ESTADOS_ASISTENCIA, 
        default='Pendiente',
        help_text="Asistencia del docente registrada por él mismo"
    )
    
    # REGISTRO DEL ESTUDIANTE (lo que registra el estudiante sobre el docente)
    asistencia_docente_por_estudiante = models.CharField(
        max_length=15, 
        choices=ESTADOS_ASISTENCIA, 
        default='Pendiente',
        help_text="Asistencia del docente registrada por el estudiante"
    )
    
    # CAMPOS ADICIONALES PARA TRAZABILIDAD
    fecha_registro_docente = models.DateTimeField(
        null=True, blank=True,
        help_text="Fecha cuando el docente registró las asistencias"
    )
    
    fecha_registro_estudiante = models.DateTimeField(
        null=True, blank=True,
        help_text="Fecha cuando el estudiante registró la asistencia del docente"
    )
    
    # CAMPOS EXISTENTES
    temas_tratados = models.TextField(blank=True, null=True, help_text="Temas abordados durante este bloque")
    observaciones = models.TextField(blank=True, null=True, help_text="Observaciones adicionales para este bloque")
    
    class Meta:
        verbose_name = "Bloque de Asesoría"
        verbose_name_plural = "Bloques de Asesorías"
        unique_together = ('asesoria', 'bloque_horario')
        
    def __str__(self):
        return f"Bloque {self.bloque_horario} para Asesoría {self.asesoria.id}"
    
    def hay_conflicto_asistencia_docente(self):
        """
        Detecta si hay conflicto entre lo que registró el docente y el estudiante
        sobre la asistencia del docente
        """
        if (self.asistencia_docente_por_docente != 'Pendiente' and 
            self.asistencia_docente_por_estudiante != 'Pendiente' and
            self.asistencia_docente_por_docente != self.asistencia_docente_por_estudiante):
            return True
        return False
    
    def get_estado_asistencia_docente_final(self):
        """
        Determina el estado final de asistencia del docente según reglas de negocio
        Puedes personalizar esta lógica según tus necesidades
        """
        if self.hay_conflicto_asistencia_docente():
            # En caso de conflicto, podrías dar prioridad al estudiante
            # o marcarlo como "En revisión"
            return "En revisión"
        
        # Si no hay conflicto, usar el registro disponible
        if self.asistencia_docente_por_estudiante != 'Pendiente':
            return self.asistencia_docente_por_estudiante
        elif self.asistencia_docente_por_docente != 'Pendiente':
            return self.asistencia_docente_por_docente
        else:
            return 'Pendiente'
    
    def get_conflictos(self):
        """
        Devuelve un diccionario con información sobre conflictos
        """
        conflictos = {}
        
        if self.hay_conflicto_asistencia_docente():
            conflictos['asistencia_docente'] = {
                'docente_dice': self.asistencia_docente_por_docente,
                'estudiante_dice': self.asistencia_docente_por_estudiante,
                'fecha_docente': self.fecha_registro_docente,
                'fecha_estudiante': self.fecha_registro_estudiante
            }
        
        return conflictos
    
class GrupoInvestigacion(models.Model):
    """
    Representa un grupo de trabajo de grado para asesorías de investigación.
    Un grupo puede tener entre 1 y 3 estudiantes y trabaja en un único proyecto
    dentro de una asignatura de investigación en un periodo dado.
    """
    ESTADOS = [
        ('Activo', 'Activo'),
        ('Finalizado', 'Finalizado'),
        ('Cancelado', 'Cancelado'),
    ]

    nombre_proyecto = models.CharField(
        max_length=500,
        help_text="Nombre o título del proyecto de investigación (obligatorio)"
    )
    periodo = models.ForeignKey(
        Periodo,
        on_delete=models.CASCADE,
        related_name='grupos_investigacion'
    )
    asignatura = models.ForeignKey(
        'Asignatura',
        on_delete=models.CASCADE,
        related_name='grupos_investigacion',
        help_text="Debe ser una asignatura del área de investigación"
    )
    docente = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='grupos_investigacion_asesorados',
        limit_choices_to={'rol': 'Docente'}
    )
    estudiantes = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name='grupos_investigacion',
        limit_choices_to={'rol': 'Estudiante'},
        help_text="Entre 1 y 3 estudiantes por grupo"
    )
    estado = models.CharField(
        max_length=15,
        choices=ESTADOS,
        default='Activo'
    )
    grupo_origen = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='clones',
        help_text="Grupo del que se derivó este por clonación. Nulo si es un grupo original."
    )
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_modificacion = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Grupo de Investigación"
        verbose_name_plural = "Grupos de Investigación"
        ordering = ['-periodo__codigo']

    def __str__(self):
        nombre = self.nombre_proyecto or f"Grupo sin nombre (ID {self.pk})"
        return f"{nombre} — {self.asignatura} [{self.periodo}]"

    def clean(self):
        # Validar que el periodo del grupo coincida con el de la asignatura
        if self.asignatura_id and self.periodo_id:
            if self.asignatura.periodo_id != self.periodo_id:
                raise ValidationError(
                    "El periodo del grupo debe coincidir con el periodo de la asignatura."
                )

    def get_estudiantes(self):
        """Devuelve el queryset de estudiantes del grupo."""
        return self.estudiantes.all()
        
class Asesoria(models.Model):
    ESTADOS = [
        ('Aprobada', 'Aprobada'),
        ('En curso', 'En curso'),
        ('Cancelada', 'Cancelada'),
        ('Finalizada', 'Finalizada'),
    ]
    
    # Estados de asistencia actualizados
    ESTADOS_ASISTENCIA = [
    ('Asistencia pendiente de registro', 'Asistencia pendiente de registro'),
    ('No asistió a ningún bloque', 'No asistió a ningún bloque'),
    ('Asistió a todos los bloques', 'Asistió a todos los bloques'),
    ('Asistió parcialmente', 'Asistió parcialmente'),
    ('En revisión', 'En revisión'),  # Nuevo estado para conflictos
]

    estudiante = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='asesorias_solicitadas',
        null=True,
        blank=True,
        help_text="Estudiante individual. Dejar vacío si la asesoría pertenece a un grupo de investigación."
    )
    docente = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='asesorias_impartidas')
    asignatura = models.ForeignKey('Asignatura', on_delete=models.CASCADE, related_name='asesorias')
    periodo = models.ForeignKey(Periodo, on_delete=models.CASCADE, related_name='asesorias', null=True, blank=True)
    # Nuevo: Usamos una relación ManyToMany a través del modelo AsesoriaBloque
    bloques_horario = models.ManyToManyField(
        'BloqueHorario', 
        through='AsesoriaBloque', 
        related_name='asesorias_relacionadas'
    )
    # Mantenemos este campo para compatibilidad con código existente y lo usaremos para el bloque principal
    bloque_horario = models.ForeignKey('BloqueHorario', on_delete=models.CASCADE, related_name='asesorias')
    grupo_investigacion = models.ForeignKey(
        'GrupoInvestigacion',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='asesorias',
        help_text="Grupo de investigación asociado. Si se especifica, no usar `estudiante`."
    )
    # Guardado al eliminar el grupo para mantener el histórico visible
    nombre_grupo_historico = models.CharField(
        max_length=500,
        blank=True,
        null=True,
        help_text="Nombre del grupo de investigación guardado como histórico al eliminarlo."
    )
    participantes_historicos = models.JSONField(
        null=True,
        blank=True,
        help_text="Lista de estudiantes del grupo guardada como histórico al eliminarlo."
    )
    # Campo lugar de encuentro sin valor por defecto (debe ser registrado por el docente)
    fecha_solicitud = models.DateTimeField(auto_now_add=True)
    estado = models.CharField(max_length=15, choices=ESTADOS, default='Aprobada')
    motivo = models.TextField(blank=True, null=True)
    # comentarios = models.TextField(blank=True, null=True)
    
    # Estados de asistencia general (para mantener compatibilidad y resumen)
    asistencia_estudiante = models.CharField(
        max_length=50, 
        choices=ESTADOS_ASISTENCIA, 
        default='Asistencia pendiente de registro',
        help_text="Estado general de asistencia del estudiante a la asesoría"
    )
    asistencia_docente = models.CharField(
        max_length=50, 
        choices=ESTADOS_ASISTENCIA, 
        default='Asistencia pendiente de registro',
        help_text="Estado general de asistencia del docente a la asesoría"
    )
    
    temas_tratados = models.TextField(blank=True, null=True, help_text="Temas abordados durante la asesoría")
    observaciones = models.TextField(blank=True, null=True, help_text="Observaciones adicionales del docente")
    compromisos = models.TextField(blank=True, null=True, help_text="Compromisos adquiridos para futuras asesorías")
    
    comentario_calificacion = models.TextField(
        blank=True,
        null=True,
        help_text="Comentario opcional sobre la asesoría"
    )
    fecha_calificacion = models.DateTimeField(
        blank=True,
        null=True,
        help_text="Fecha en que se realizó el comentario"
    )

    MOTIVOS_CANCELACION = [
        ('Problemas personales', 'Problemas personales'),
        ('Cruce de horario', 'Cruce de horario'),
        ('Ya no necesita la asesoría', 'Ya no necesita la asesoría'),
        ('Otro', 'Otro'),
    ]
    motivo_cancelacion = models.CharField(
        max_length=50,
        choices=MOTIVOS_CANCELACION,
        blank=True,
        null=True,
        help_text="Motivo de cancelación registrado por el estudiante"
    )
    descripcion_cancelacion = models.TextField(
        blank=True,
        null=True,
        help_text="Descripción adicional cuando el motivo es 'Otro'"
    )
    cancelada_por = models.CharField(
        max_length=20,
        choices=[('Estudiante', 'Estudiante'), ('Docente', 'Docente')],
        blank=True,
        null=True,
        help_text="Quién realizó la cancelación"
    )
    fecha_cancelacion = models.DateTimeField(
        blank=True,
        null=True,
        help_text="Fecha y hora en que se realizó la cancelación"
    )

    class Meta:
        verbose_name = "Asesoría"
        verbose_name_plural = "Asesorías"
        
        
    def __str__(self):
        return f"Asesoría de {self.asignatura} - {self.estudiante} con {self.docente} - {self.periodo}"
        
    def save(self, *args, **kwargs):
        # Si no se especifica periodo, usar el periodo de la asignatura
        if not self.periodo_id and self.asignatura_id:
            self.periodo = self.asignatura.periodo
            
        # Al guardar aseguramos que el bloque_horario (para compatibilidad)
        # sea también el primer bloque de la relación many-to-many
        super().save(*args, **kwargs)
        
        # Después de guardar, aseguramos que el bloque_horario principal
        # esté en la relación many-to-many
        if self.bloque_horario and not self.bloques_horario.filter(id=self.bloque_horario.id).exists():
            AsesoriaBloque.objects.create(asesoria=self, bloque_horario=self.bloque_horario)
    
    def clean(self):
        # Validar que el periodo de la asesoría coincida con el de la asignatura
        if self.asignatura and self.periodo and self.asignatura.periodo != self.periodo:
            raise ValidationError(
                "El periodo de la asesoría debe coincidir con el periodo de la asignatura."
            )

        # Validar exclusividad: estudiante individual VS grupo de investigación
        tiene_estudiante = bool(self.estudiante_id)
        tiene_grupo = bool(self.grupo_investigacion_id)

        if tiene_estudiante and tiene_grupo:
            raise ValidationError(
                "Una asesoría no puede tener simultáneamente un estudiante individual "
                "y un grupo de investigación. Elige solo uno."
            )

        if not tiene_estudiante and not tiene_grupo:
            raise ValidationError(
                "Una asesoría debe estar asociada a un estudiante individual "
                "o a un grupo de investigación."
            )

        # Si hay grupo, validar coherencia de periodo y asignatura
        if tiene_grupo:
            grupo = self.grupo_investigacion
            if self.periodo_id and grupo.periodo_id != self.periodo_id:
                raise ValidationError(
                    "El periodo de la asesoría debe coincidir con el periodo del grupo de investigación."
                )
            if self.asignatura_id and grupo.asignatura_id != self.asignatura_id:
                raise ValidationError(
                    "La asignatura de la asesoría debe coincidir con la asignatura del grupo de investigación."
                )
            
    def get_participantes(self):
        """
        Devuelve los estudiantes involucrados en esta asesoría.
        - Asesoría individual → lista con el único estudiante.
        - Asesoría de investigación → todos los estudiantes del grupo.
        Siempre retorna un iterable, nunca None.
        """
        if self.grupo_investigacion_id:
            return self.grupo_investigacion.get_estudiantes()
        if self.estudiante:
            # Devolvemos un queryset de un solo elemento para consistencia
            from django.contrib.auth import get_user_model
            User = get_user_model()
            return User.objects.filter(pk=self.estudiante_id)
        return []

    @property
    def es_investigacion(self):
        """True si la asesoría pertenece a un grupo de investigación."""
        return self.grupo_investigacion_id is not None
    
    def actualizar_asistencia_general(self):
        """
        Actualiza los estados de asistencia general basándose en los bloques individuales
        """
        bloques = self.bloques_asesoria.all()

        if not bloques.exists():
            return

        total_bloques = bloques.count()
    
        # === LÓGICA PARA ASISTENCIA DEL ESTUDIANTE (basada solo en lo que registra el docente) ===
        bloques_estudiante_asistio = bloques.filter(asistencia_estudiante_por_docente='Si asistió').count()
        bloques_estudiante_no_asistio = bloques.filter(asistencia_estudiante_por_docente='No asistió').count()
        bloques_estudiante_pendientes = bloques.filter(asistencia_estudiante_por_docente='Pendiente').count()
    
        print(f"DEBUG - Total bloques: {total_bloques}")
        print(f"DEBUG - Estudiante asistió: {bloques_estudiante_asistio}")
        print(f"DEBUG - Estudiante no asistió: {bloques_estudiante_no_asistio}")
        print(f"DEBUG - Estudiante pendientes: {bloques_estudiante_pendientes}")
    
        if bloques_estudiante_pendientes == total_bloques:
            # Todos los bloques están pendientes
            self.asistencia_estudiante = 'Asistencia pendiente de registro'
        elif bloques_estudiante_asistio == total_bloques:
            # Asistió a todos los bloques
            self.asistencia_estudiante = 'Asistió a todos los bloques'
        elif bloques_estudiante_no_asistio == total_bloques:
            # No asistió a ningún bloque
            self.asistencia_estudiante = 'No asistió a ningún bloque'
        else:
            # Asistió parcialmente (asistió a algunos pero no a todos)
            self.asistencia_estudiante = 'Asistió parcialmente'
    
        # === LÓGICA PARA ASISTENCIA DEL DOCENTE (comparando registros del docente vs estudiante) ===
    
        # Contamos los registros del docente sobre sí mismo
        bloques_docente_autoregistro_asistio = bloques.filter(asistencia_docente_por_docente='Si asistió').count()
        bloques_docente_autoregistro_no_asistio = bloques.filter(asistencia_docente_por_docente='No asistió').count()
        bloques_docente_autoregistro_pendientes = bloques.filter(asistencia_docente_por_docente='Pendiente').count()
    
        # Contamos los registros del estudiante sobre el docente
        bloques_estudiante_dice_docente_asistio = bloques.filter(asistencia_docente_por_estudiante='Si asistió').count()
        bloques_estudiante_dice_docente_no_asistio = bloques.filter(asistencia_docente_por_estudiante='No asistió').count()
        bloques_estudiante_dice_docente_pendientes = bloques.filter(asistencia_docente_por_estudiante='Pendiente').count()
    
        print(f"DEBUG - Docente auto-registro asistió: {bloques_docente_autoregistro_asistio}")
        print(f"DEBUG - Docente auto-registro no asistió: {bloques_docente_autoregistro_no_asistio}")
        print(f"DEBUG - Docente auto-registro pendientes: {bloques_docente_autoregistro_pendientes}")
        print(f"DEBUG - Estudiante dice docente asistió: {bloques_estudiante_dice_docente_asistio}")
        print(f"DEBUG - Estudiante dice docente no asistió: {bloques_estudiante_dice_docente_no_asistio}")
        print(f"DEBUG - Estudiante dice docente pendientes: {bloques_estudiante_dice_docente_pendientes}")
    
        # Si alguno de los dos tipos de registro está completamente pendiente, marcar como pendiente
        if (bloques_docente_autoregistro_pendientes == total_bloques or 
            bloques_estudiante_dice_docente_pendientes == total_bloques):
            self.asistencia_docente = 'Asistencia pendiente de registro'
            print(f"DEBUG - Asignando pendiente porque: docente_pendientes={bloques_docente_autoregistro_pendientes}, estudiante_pendientes={bloques_estudiante_dice_docente_pendientes}, total={total_bloques}")
        else:
            # Determinar estados según los registros del docente y del estudiante
        
            # Estado según el docente sobre sí mismo
            if bloques_docente_autoregistro_asistio == total_bloques:
                estado_docente_autoregistro = "todos"
            elif bloques_docente_autoregistro_no_asistio == total_bloques:
                estado_docente_autoregistro = "ninguno"
            else:
                estado_docente_autoregistro = "parcial"
        
            # Estado según el estudiante sobre el docente
            if bloques_estudiante_dice_docente_asistio == total_bloques:
                estado_estudiante_sobre_docente = "todos"
            elif bloques_estudiante_dice_docente_no_asistio == total_bloques:
                estado_estudiante_sobre_docente = "ninguno"
            else:
                estado_estudiante_sobre_docente = "parcial"
        
            print(f"DEBUG - Estado docente auto-registro: {estado_docente_autoregistro}")
            print(f"DEBUG - Estado estudiante sobre docente: {estado_estudiante_sobre_docente}")
        
            # Aplicar la lógica de comparación según los requisitos
            if estado_docente_autoregistro == "todos":
                if estado_estudiante_sobre_docente == "ninguno":
                    # Docente dice que asistió a todos, estudiante dice que no asistió a ninguno
                    self.asistencia_docente = "En revisión"
                elif estado_estudiante_sobre_docente == "todos":
                    # Docente dice que asistió a todos, estudiante confirma que asistió a todos
                    self.asistencia_docente = "Asistió a todos los bloques"
                else:  # estado_estudiante_sobre_docente == "parcial"
                    # Docente dice que asistió a todos, estudiante dice que asistió parcialmente
                    self.asistencia_docente = "En revisión"
                
            elif estado_docente_autoregistro == "ninguno":
                if estado_estudiante_sobre_docente == "ninguno":
                    # Docente dice que no asistió a ninguno, estudiante confirma que no asistió a ninguno
                    self.asistencia_docente = "No asistió a ningún bloque"
                elif estado_estudiante_sobre_docente == "todos":
                    # Docente dice que no asistió a ninguno, estudiante dice que asistió a todos
                    self.asistencia_docente = "En revisión"
                else:  # estado_estudiante_sobre_docente == "parcial"
                    # Docente dice que no asistió a ninguno, estudiante dice que asistió parcialmente
                    self.asistencia_docente = "En revisión"
                
            else:  # estado_docente_autoregistro == "parcial"
                if estado_estudiante_sobre_docente == "parcial":
                    # Docente dice que asistió parcialmente, estudiante confirma asistencia parcial
                    self.asistencia_docente = "Asistió parcialmente"
                elif estado_estudiante_sobre_docente == "ninguno":
                    # Docente dice que asistió parcialmente, estudiante dice que no asistió a ninguno
                    self.asistencia_docente = "En revisión"
                else:  # estado_estudiante_sobre_docente == "todos"
                    # Docente dice que asistió parcialmente, estudiante dice que asistió a todos
                    self.asistencia_docente = "En revisión"

        print(f"DEBUG - Asistencia estudiante final: {self.asistencia_estudiante}")
        print(f"DEBUG - Asistencia docente final: {self.asistencia_docente}")
        self.save()
            
class RecordatorioEnviado(models.Model):
    asesoria = models.ForeignKey('Asesoria', on_delete=models.CASCADE, related_name='recordatorios')
    fecha_envio = models.DateTimeField(auto_now_add=True)
    tipo_recordatorio = models.CharField(max_length=100, default='24_horas')
    
    class Meta:
        verbose_name = "Recordatorio Enviado"
        verbose_name_plural = "Recordatorios Enviados"
        unique_together = ('asesoria', 'tipo_recordatorio')
    
    def __str__(self):
        return f"Recordatorio {self.tipo_recordatorio} para asesoría {self.asesoria.id}"
    

class CancelacionBloque(models.Model):
    """
    Registra la cancelación de un rango de tiempo en el horario de un docente
    para un día específico.

    - Los BloqueHorario dentro de ese rango quedan bloqueados y no aparecen
      como disponibles para los estudiantes.
    - Las asesorías (Aprobada / En curso) que caigan en ese rango se cancelan
      automáticamente y los estudiantes son notificados por email.
    - La cancelación aplica SOLO al día indicado; no afecta otros días del
      horario regular.
    """

    MOTIVOS_PREDEFINIDOS = [
        ("Reunión",         "Reunión"),
        ("Capacitación",    "Capacitación"),
        ("Enfermedad",      "Enfermedad"),
        ("Asunto personal", "Asunto personal"),
        ("Otro",            "Otro"),
    ]

    docente = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cancelaciones_bloques",
    )
    periodo = models.ForeignKey(
        "Periodo",
        on_delete=models.CASCADE,
        related_name="cancelaciones_bloques",
    )
    fecha = models.DateField(
        help_text="Día específico en que aplica la cancelación"
    )
    hora_inicio = models.TimeField(
        help_text="Inicio del rango cancelado"
    )
    hora_fin = models.TimeField(
        help_text="Fin del rango cancelado"
    )
    motivo = models.CharField(
        max_length=50,
        choices=MOTIVOS_PREDEFINIDOS,
        default="Otro",
    )
    descripcion = models.TextField(
        blank=True,
        null=True,
        help_text="Descripción adicional del motivo de cancelación",
    )
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    # IDs de las asesorías que fueron canceladas automáticamente
    asesorias_canceladas = models.JSONField(
        default=list,
        blank=True,
        help_text="IDs de asesorías canceladas automáticamente por esta cancelación",
    )

    class Meta:
        verbose_name = "Cancelación de Bloque"
        verbose_name_plural = "Cancelaciones de Bloques"
        ordering = ["-fecha", "-hora_inicio"]

    def __str__(self):
        return (
            f"Cancelación {self.docente.nombre_usuario} — "
            f"{self.fecha} {self.hora_inicio.strftime('%H:%M')}–"
            f"{self.hora_fin.strftime('%H:%M')}"
        )

    def clean(self):
        if self.hora_inicio and self.hora_fin and self.hora_inicio >= self.hora_fin:
            raise ValidationError(
                "La hora de inicio debe ser anterior a la hora de fin"
            )
        if self.periodo and self.fecha:
            if (
                self.fecha < self.periodo.fecha_inicio
                or self.fecha > self.periodo.fecha_fin
            ):
                raise ValidationError(
                    f"La fecha debe estar dentro del periodo {self.periodo.codigo}"
                )

    def bloques_afectados(self):
        """
        Retorna el QuerySet de BloqueHorario del docente en esa fecha
        que se solapan con el rango cancelado.
        Útil para inspección o para mostrar al docente qué bloques quedan bloqueados.
        """
        return BloqueHorario.objects.filter(
            fecha=self.fecha,
            hora_inicio__lt=self.hora_fin,
            hora_fin__gt=self.hora_inicio,
        ).filter(
            models.Q(horario__docente=self.docente) |
            models.Q(horario_adicional__docente=self.docente)
        )