# middleware.py
from django.utils.deprecation import MiddlewareMixin
from .models import Periodo, Usuario

class PeriodoMiddleware(MiddlewareMixin):
    def process_request(self, request):
        if request.user.is_authenticated and request.user.periodo is None:
            # Buscar el periodo activo más reciente
            periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()
            if periodo_activo:
                request.user.periodo = periodo_activo
                request.user.save()