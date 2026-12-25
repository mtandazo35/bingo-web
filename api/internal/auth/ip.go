package auth

import "net/netip"

const bitsPrefijoIPv6 = 64

// claveIP agrupa las direcciones IPv6 por /64 para contar los intentos.
func claveIP(ip string) string {
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	a = a.Unmap().WithZone("")
	if a.Is6() {
		return netip.PrefixFrom(a, bitsPrefijoIPv6).Masked().String()
	}
	return a.String()
}
