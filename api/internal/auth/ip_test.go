package auth

import "testing"

func TestClaveIPLogin(t *testing.T) {
	casos := []struct {
		entrada string
		espera  string
	}{
		{"192.0.2.1", "192.0.2.1"},
		{"::ffff:192.0.2.1", "192.0.2.1"},
		{"2001:db8:1:2::1", "2001:db8:1:2::/64"},
		{"2001:db8:1:2::2", "2001:db8:1:2::/64"},
		{"2001:db8:1:3::1", "2001:db8:1:3::/64"},
		{"", ""},
	}
	for _, caso := range casos {
		if got := claveIP(caso.entrada); got != caso.espera {
			t.Errorf("claveIP(%q) = %q; esperaba %q", caso.entrada, got, caso.espera)
		}
	}
}
