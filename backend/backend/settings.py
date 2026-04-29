import os
from pathlib import Path
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = 'django-insecure-a_c=gx=(43n^-kk_h_d+fx8#h!0ip7fmi(-l#3gg(g^@)0ww42'

DEBUG = True

ALLOWED_HOSTS = [
    "app.academicadvising.online",
    "api.academicadvising.online",
    "localhost",
    "127.0.0.1",
]

# =====================================
# 🔥 CLOUDFLARE / PROXY (CLAVE)
# =====================================
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True
SECURE_SSL_REDIRECT = False  # NO poner en True con Cloudflare Tunnel

# =====================================
# APPS
# =====================================
INSTALLED_APPS = [
    'usuarios',
    "corsheaders",
    'rest_framework',
    'django_celery_beat',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
]

AUTH_USER_MODEL = 'usuarios.Usuario'

# =====================================
# MIDDLEWARE (ORDEN IMPORTANTE)
# =====================================
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # 🔴 DEBE IR PRIMERO
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'usuarios.middleware.PeriodoMiddleware',
]

ROOT_URLCONF = 'backend.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [os.path.join(BASE_DIR, 'templates')],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'backend.wsgi.application'

# =====================================
# DATABASE
# =====================================
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'asesorias_cesmag',
        'USER': 'postgres',
        'PASSWORD': 'unicesmag',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}

# =====================================
# 🔥 CORS (CONFIG CORRECTA PARA MOBILE)
# =====================================
CORS_ALLOW_ALL_ORIGINS = False

CORS_ALLOWED_ORIGINS = [
    "https://app.academicadvising.online",
]

CORS_ALLOW_CREDENTIALS = True

CORS_ALLOW_HEADERS = list(default_headers) + [
    'X-CSRFToken',
]

CORS_ALLOW_METHODS = [
    "DELETE",
    "GET",
    "OPTIONS",
    "PATCH",
    "POST",
    "PUT",
]

CORS_EXPOSE_HEADERS = ['Content-Type', 'X-CSRFToken']

CORS_PREFLIGHT_MAX_AGE = 86400

# =====================================
# 🔥 CSRF (CLAVE)
# =====================================
CSRF_TRUSTED_ORIGINS = [
    "https://app.academicadvising.online",
    "https://api.academicadvising.online",
]

# =====================================
# 🔥 COOKIES (CLAVE PARA MOVILES)
# =====================================
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

SESSION_COOKIE_SAMESITE = "None"
CSRF_COOKIE_SAMESITE = "None"

CSRF_COOKIE_HTTPONLY = False

# =====================================
# SEGURIDAD EXTRA
# =====================================
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True

# =====================================
# PASSWORD VALIDATION
# =====================================
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# =====================================
# INTERNACIONALIZACIÓN
# =====================================
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'America/Bogota'
USE_I18N = True
USE_TZ = True

# =====================================
# STATIC
# =====================================
STATIC_URL = 'static/'
STATICFILES_DIRS = [BASE_DIR / 'static']

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# =====================================
# EMAIL
# =====================================
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = "smtp.gmail.com"
EMAIL_PORT = 587
EMAIL_USE_TLS = True
EMAIL_HOST_USER = "academicadvisingcesmag@gmail.com"
EMAIL_HOST_PASSWORD = "vutk mkdu kggl qrgd"

# =====================================
# CELERY
# =====================================
from celery.schedules import crontab

CELERY_BROKER_URL = 'redis://localhost:6379/0'
CELERY_RESULT_BACKEND = 'redis://localhost:6379/0'
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'America/Bogota'
CELERY_ENABLE_UTC = True

CELERY_BEAT_SCHEDULE = {
    'recordatorios-15-minutos': {
        'task': 'usuarios.tasks.enviar_recordatorios_15_minutos',
        'schedule': crontab(minute='*/5'),
    },
    'recordatorios-1-hora': {
        'task': 'usuarios.tasks.enviar_recordatorios_1_hora',
        'schedule': crontab(minute='*/10'),
    },
    'recordatorios-diarios': {
        'task': 'usuarios.tasks.enviar_recordatorios_diarios',
        'schedule': crontab(minute='*/30'),
    },
    'limpieza-recordatorios': {
        'task': 'usuarios.tasks.limpiar_recordatorios_antiguos',
        'schedule': crontab(hour=2, minute=0),
    },
}
