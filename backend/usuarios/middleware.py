# middleware.py

from django.http import JsonResponse
from django.utils import timezone

class PeriodoMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def process_request(self, request):
        if request.user.is_authenticated and not request.user.periodos.exists():
            # Obtener el periodo activo más reciente
            from .models import Periodo
            periodo_activo = Periodo.objects.filter(activo=True).order_by('-fecha_inicio').first()
            
            if periodo_activo:
                # Asignar el usuario al periodo activo
                request.user.periodos.add(periodo_activo)
                request.user.save()

    def __call__(self, request):
        self.process_request(request)
        response = self.get_response(request)
        return response