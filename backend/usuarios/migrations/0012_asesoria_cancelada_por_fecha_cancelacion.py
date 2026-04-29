from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0011_asesoria_motivo_cancelacion'),
    ]

    operations = [
        migrations.AddField(
            model_name='asesoria',
            name='cancelada_por',
            field=models.CharField(
                blank=True,
                choices=[('Estudiante', 'Estudiante'), ('Docente', 'Docente')],
                max_length=20,
                null=True,
                help_text='Quién realizó la cancelación',
            ),
        ),
        migrations.AddField(
            model_name='asesoria',
            name='fecha_cancelacion',
            field=models.DateTimeField(
                blank=True,
                null=True,
                help_text='Fecha y hora en que se realizó la cancelación',
            ),
        ),
    ]
