"""
Load the fixed public pages (their editor schema and starting content, the
copy that used to be hard-coded in the frontend) into the database.

    python manage.py seed_site_pages            # create missing pages; refresh schema of existing ones
    python manage.py seed_site_pages --reset    # also overwrite edited content with the fixture

Schema, label, description, path and order always follow the fixture, so a new
field ships with a deploy. Content of an existing page is never overwritten
without --reset; a field the fixture adds is filled with its starting value.
"""
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.publications.models import SitePage

FIXTURE = Path(__file__).resolve().parents[2] / 'fixtures' / 'site_pages.json'


class Command(BaseCommand):
    help = 'Seed the editable public pages (schema and starting content).'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true', help='Overwrite edited content with the fixture.')

    @transaction.atomic
    def handle(self, *args, **options):
        pages = json.loads(FIXTURE.read_text(encoding='utf-8'))
        created = updated = 0
        for item in pages:
            meta = {
                'label': item['label'],
                'description': item['description'],
                'path': item['path'],
                'order': item['order'],
                'schema': item['schema'],
            }
            page = SitePage.objects.filter(key=item['key']).first()
            if page is None:
                SitePage.objects.create(key=item['key'], content=item['content'], **meta)
                created += 1
                continue
            for field, value in meta.items():
                setattr(page, field, value)
            if options['reset']:
                page.content = item['content']
            else:
                # Keep edits; only fill fields the page does not have yet.
                page.content = {**item['content'], **page.content}
            page.save()
            updated += 1
        self.stdout.write(self.style.SUCCESS(f'Site pages: {created} created, {updated} updated.'))
