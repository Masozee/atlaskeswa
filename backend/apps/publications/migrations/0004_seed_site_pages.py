from django.core.management import call_command
from django.db import migrations


def seed(apps, schema_editor):
    # Creates missing pages; content edited in the CMS is never overwritten.
    call_command('seed_site_pages')


class Migration(migrations.Migration):
    dependencies = [('publications', '0003_site_page')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
