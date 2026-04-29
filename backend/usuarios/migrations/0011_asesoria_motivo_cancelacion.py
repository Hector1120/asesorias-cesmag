from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0010_add_participantes_historicos_to_asesoria'),
    ]

    operations = [
        migrations.AddField(
            model_name='asesoria',
            name='motivo_cancelacion',
            field=models.CharField(
                blank=True,
                choices=[
                    ('Problemas personales', 'Problemas personales'),
                    ('Cruce de horario', 'Cruce de horario'),
                    ('Ya no necesita la asesoría', 'Ya no necesita la asesoría'),
                    ('Otro', 'Otro'),
                ],
                max_length=50,
                null=True,
                help_text="Motivo de cancelación registrado por el estudiante",
            ),
        ),
        migrations.AddField(
            model_name='asesoria',
            name='descripcion_cancelacion',
            field=models.TextField(
                blank=True,
                null=True,
                help_text="Descripción adicional cuando el motivo es 'Otro'",
            ),
        ),
    ]
