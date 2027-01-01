package com.isola.mangashelf;
import org.junit.Test;
import static org.junit.Assert.*;
public class SiteScannerTest {
 @Test public void metadataAndFeeds(){String page="<meta property=\"og:title\" content=\"Example\"><meta property=\"og:image\" content=\"/cover.jpg\"><link rel=\"alternate\" type=\"application/rss+xml\" href=\"/rss\">";String base="https://example.org/book";assertArrayEquals(new String[]{"Example","https://example.org/cover.jpg"},SiteScanner.metadata(page,base));assertEquals("https://example.org/rss",SiteScanner.feedLink(page,base));}
 @Test public void recognizesFullwidthChapter(){assertEquals(12,SiteScanner.chapter("第１２話"));assertEquals(3,SiteScanner.chapter("3화"));assertTrue(SiteScanner.episodeLabel("番外編"));}
 @Test public void restrictsToWork(){String base="https://comic-walker.com/detail/KC_01";assertTrue(SiteScanner.allowed(base,base+"/episodes/ep1","第1話",false));assertFalse(SiteScanner.allowed(base,"https://comic-walker.com/detail/KC_02/episodes/ep1","第1話",false));assertFalse(SiteScanner.allowed(base,"https://example.com/episode/1","第1話",false));}
 @Test public void officialSeriesLink(){String base="https://shonenjumpplus.com/episode/123";assertTrue(SiteScanner.allowed(base,"https://shonenjumpplus.com/episode/456","第2話",false));assertFalse(SiteScanner.allowed(base,"https://shonenjumpplus.com/search?q=manga","第2話",false));}
}
