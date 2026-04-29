from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0005_alter_asesoria_estudiante_grupoinvestigacion_and_more'),
    ]

    operations = [
        # Paso 1: rellenar filas existentes que tengan NULL
        migrations.RunSQL(
            sql="UPDATE usuarios_grupoinvestigacion SET nombre_proyecto = 'Sin nombre' WHERE nombre_proyecto IS NULL OR nombre_proyecto = '';",
            reverse_sql=migrations.RunSQL.noop,
        ),
        # Paso 2: quitar null=True y blank=True del campo
        migrations.AlterField(
            model_name='grupoinvestigacion',
            name='nombre_proyecto',
            field=models.CharField(
                max_length=300,
                help_text='Nombre o título del proyecto de investigación (obligatorio)',
            ),
        ),
    ]
