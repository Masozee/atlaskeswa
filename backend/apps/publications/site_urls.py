from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .site_content import SitePageViewSet

router = DefaultRouter()
router.register(r'', SitePageViewSet, basename='site-page')

urlpatterns = [
    path('', include(router.urls)),
]
